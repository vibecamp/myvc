import { isDeepStrictEqual } from 'node:util'
import { and, eq, inArray, ne } from 'drizzle-orm'
import { alias } from 'drizzle-orm/pg-core'
import { z } from 'zod'
import type {
    AdminApplication,
    ApplicationFormView,
    ApplicationResponse,
    ApplicationStatus,
    Festival,
    MyApplication,
} from '@/contract/route-types'
import { db } from '@/db'
import * as s from '@/db/schema'
import dayjs from '@/lib/dayjs'
import type { RouteResult } from '@/lib/define-route'
import { MAX_ANSWER, MAX_NAME } from '@/lib/limits'
import { phaseOf } from '@/lib/period'
import { allFestivals } from './festivals'
import { decisionEmail, sendMail } from './mail'
import { hasRole } from './roles'
import { windowColumns, windowInput, windowOf } from './windows'

type Form = typeof s.application_form.$inferSelect
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]

const isOpen = (form: Form) => form.published && phaseOf(windowOf(form)) === 'open'

async function primaryAttendee(accountId: string) {
    const [attendee] = await db
        .select({ name: s.attendee.name })
        .from(s.attendee)
        .where(
            and(
                eq(s.attendee.associated_account_id, accountId),
                eq(s.attendee.is_primary_for_account, true),
            ),
        )
    return attendee
}

export async function myApplications(accountId: string): Promise<MyApplication[]> {
    const today = dayjs.utc().format('YYYY-MM-DD')
    const [forms, responses] = await Promise.all([
        db
            .select({ form: s.application_form, end_date: s.festival.end_date })
            .from(s.application_form)
            .innerJoin(s.festival, eq(s.festival.festival_id, s.application_form.festival_id))
            .orderBy(s.application_form.created_at),
        db
            .select()
            .from(s.application_response)
            .where(eq(s.application_response.account_id, accountId)),
    ])
    return forms.flatMap(({ form, end_date }) => {
        const response = responses.find((r) => r.application_form_id === form.application_form_id)
        const open = isOpen(form)
        // people still need to see how theirs went until the festival is over
        if (!open && !(response && end_date >= today)) return []
        return [
            {
                application_id: form.application_form_id,
                title: form.title,
                festival_id: form.festival_id,
                open,
                status: (response?.status ?? null) as ApplicationStatus | null,
            },
        ]
    })
}

export async function approvedApplicationIds(accountId: string | null): Promise<Set<string>> {
    if (!accountId) return new Set()
    const rows = await db
        .select({ id: s.application_response.application_form_id })
        .from(s.application_response)
        .where(
            and(
                eq(s.application_response.account_id, accountId),
                eq(s.application_response.status, 'approved'),
            ),
        )
    return new Set(rows.map((r) => r.id))
}

const idInput = z.strictObject({ application_id: z.uuid() })

async function formById(id: string) {
    const [form] = await db
        .select()
        .from(s.application_form)
        .where(eq(s.application_form.application_form_id, id))
    return form
}

// held until the transaction ends, so nobody can respond to questions as they're being changed or deleted
async function lockForm(tx: Tx, id: string, strength: 'update' | 'share') {
    const [form] = await tx
        .select()
        .from(s.application_form)
        .where(eq(s.application_form.application_form_id, id))
        .for(strength)
    return form
}

const countResponses = (tx: Tx, id: string) =>
    tx.$count(s.application_response, eq(s.application_response.application_form_id, id))

export async function applicationForm(
    accountId: string,
    input: unknown,
): Promise<RouteResult<ApplicationFormView>> {
    const parsed = idInput.safeParse(input)
    if (!parsed.success) return [null, 400]
    const form = await formById(parsed.data.application_id)
    if (!form) return [null, 404]
    const [response] = await db
        .select()
        .from(s.application_response)
        .where(
            and(
                eq(s.application_response.application_form_id, form.application_form_id),
                eq(s.application_response.account_id, accountId),
            ),
        )
    const open = isOpen(form)
    if (!open && !response) return [null, 404]
    return [
        {
            application_id: form.application_form_id,
            title: form.title,
            description: form.description,
            questions: form.questions,
            open,
            response: response
                ? { status: response.status as ApplicationStatus, answers: response.answers }
                : null,
        },
        200,
    ]
}

const submitInput = z.strictObject({
    application_id: z.uuid(),
    answers: z
        .array(
            z.strictObject({
                question: z.string(),
                answer: z.string().trim().min(1).max(MAX_ANSWER),
            }),
        )
        .max(100),
    // pages opened before this was offered don't send it
    email_decision: z.boolean().default(false),
})

export async function submitApplication(
    accountId: string,
    input: unknown,
): Promise<RouteResult<null>> {
    const parsed = submitInput.safeParse(input)
    if (!parsed.success) return [null, 400]
    const { application_id, answers, email_decision } = parsed.data
    // reviewers judge applicants by their profile, so it needs a name first
    if (!(await primaryAttendee(accountId))?.name.trim()) return [null, 409]
    return db.transaction(async (tx) => {
        const form = await lockForm(tx, application_id, 'share')
        if (!form || !isOpen(form)) return [null, 409] as const
        // the form may have been reworded since the applicant opened it
        const asked = answers.map((a) => a.question)
        if (!isDeepStrictEqual(asked, form.questions)) return [null, 409] as const
        // one response per application, so a second one is refused rather than replacing the first
        const inserted = await tx
            .insert(s.application_response)
            .values({
                application_form_id: application_id,
                account_id: accountId,
                answers: answers.map((a) => a.answer),
                email_decision,
            })
            .onConflictDoNothing()
            .returning({ account_id: s.application_response.account_id })
        return inserted.length > 0 ? ([null, 200] as const) : ([null, 409] as const)
    })
}

async function adminView(forms: Form[]): Promise<AdminApplication[]> {
    const ids = forms.map((f) => f.application_form_id)
    if (ids.length === 0) return []
    const [responses, required] = await Promise.all([
        db
            .select({
                id: s.application_response.application_form_id,
                status: s.application_response.status,
            })
            .from(s.application_response)
            .where(inArray(s.application_response.application_form_id, ids)),
        db
            .select({ id: s.purchase_type.required_application_form_id })
            .from(s.purchase_type)
            .where(inArray(s.purchase_type.required_application_form_id, ids)),
    ])
    return forms.map((form) => {
        const own = responses.filter((r) => r.id === form.application_form_id)
        return {
            application_id: form.application_form_id,
            festival_id: form.festival_id,
            title: form.title,
            description: form.description,
            questions: form.questions,
            window: windowOf(form),
            published: form.published,
            pending: own.filter((r) => r.status === 'pending').length,
            answered: own.length > 0,
            removable: own.length === 0 && !required.some((r) => r.id === form.application_form_id),
        }
    })
}

export async function applicationsOverview(
    viewerId: string,
): Promise<RouteResult<{ festivals: Festival[]; applications: AdminApplication[] }>> {
    if (!(await hasRole(viewerId, 'application_editor'))) return [null, 403]
    const [festivals, forms] = await Promise.all([
        allFestivals(),
        db.select().from(s.application_form).orderBy(s.application_form.created_at),
    ])
    return [{ festivals, applications: await adminView(forms) }, 200]
}

export async function createApplication(
    viewerId: string,
    input: unknown,
): Promise<RouteResult<{ application_id: string }>> {
    if (!(await hasRole(viewerId, 'application_editor'))) return [null, 403]
    const parsed = z
        .strictObject({ festival_id: z.uuid(), title: z.string().trim().min(1).max(MAX_NAME) })
        .safeParse(input)
    if (!parsed.success) return [null, 400]
    const [created] = await db
        .insert(s.application_form)
        .values({ ...parsed.data, questions: [] })
        .returning({ id: s.application_form.application_form_id })
    return created ? [{ application_id: created.id }, 200] : [null, 500]
}

const saveInput = z.strictObject({
    application_id: z.uuid(),
    title: z.string().trim().min(1).max(MAX_NAME),
    description: z
        .string()
        .max(10_000)
        .nullable()
        .transform((v) => v?.trim() || null),
    window: windowInput,
    questions: z
        .array(z.string().trim().min(1).max(2000))
        .min(1)
        .max(50)
        .refine((v) => new Set(v).size === v.length),
})

export async function saveApplication(
    viewerId: string,
    input: unknown,
): Promise<RouteResult<null>> {
    if (!(await hasRole(viewerId, 'application_editor'))) return [null, 403]
    const parsed = saveInput.safeParse(input)
    if (!parsed.success) return [null, 400]
    const { application_id, window, ...fields } = parsed.data
    return db.transaction(async (tx) => {
        const form = await lockForm(tx, application_id, 'update')
        if (!form) return [null, 404] as const
        const reworded = !isDeepStrictEqual(fields.questions, form.questions)
        if (reworded && (await countResponses(tx, application_id)) > 0) return [null, 409] as const
        await tx
            .update(s.application_form)
            .set({ ...fields, ...windowColumns(window) })
            .where(eq(s.application_form.application_form_id, application_id))
        return [null, 200] as const
    })
}

export async function setApplicationPublished(
    viewerId: string,
    input: unknown,
): Promise<RouteResult<null>> {
    if (!(await hasRole(viewerId, 'application_editor'))) return [null, 403]
    const parsed = z
        .strictObject({ application_id: z.uuid(), published: z.boolean() })
        .safeParse(input)
    if (!parsed.success) return [null, 400]
    const { application_id, published } = parsed.data
    const form = await formById(application_id)
    if (!form) return [null, 404]
    if (published && form.questions.length === 0) return [null, 400]
    await db
        .update(s.application_form)
        .set({ published })
        .where(eq(s.application_form.application_form_id, application_id))
    return [null, 200]
}

export async function removeApplication(
    viewerId: string,
    input: unknown,
): Promise<RouteResult<null>> {
    if (!(await hasRole(viewerId, 'application_editor'))) return [null, 403]
    const parsed = idInput.safeParse(input)
    if (!parsed.success) return [null, 400]
    const { application_id } = parsed.data
    return db.transaction(async (tx) => {
        const form = await lockForm(tx, application_id, 'update')
        if (!form) return [null, 404] as const
        const [responses, tickets] = await Promise.all([
            countResponses(tx, application_id),
            tx.$count(
                s.purchase_type,
                eq(s.purchase_type.required_application_form_id, application_id),
            ),
        ])
        if (responses + tickets > 0) return [null, 409] as const
        await tx
            .delete(s.application_form)
            .where(eq(s.application_form.application_form_id, application_id))
        return [null, 200] as const
    })
}

export async function applicationResponses(
    viewerId: string,
    input: unknown,
): Promise<RouteResult<{ questions: string[]; responses: ApplicationResponse[] }>> {
    if (!(await hasRole(viewerId, 'application_editor'))) return [null, 403]
    const parsed = idInput.safeParse(input)
    if (!parsed.success) return [null, 400]
    const form = await formById(parsed.data.application_id)
    if (!form) return [null, 404]
    const reviewer = alias(s.attendee, 'reviewer')
    const rows = await db
        .select({
            account_id: s.application_response.account_id,
            answers: s.application_response.answers,
            status: s.application_response.status,
            name: s.attendee.name,
            twitter_handle: s.attendee.twitter_handle,
            reviewer_name: reviewer.name,
        })
        .from(s.application_response)
        .leftJoin(
            s.attendee,
            and(
                eq(s.attendee.associated_account_id, s.application_response.account_id),
                eq(s.attendee.is_primary_for_account, true),
            ),
        )
        .leftJoin(
            reviewer,
            and(
                eq(reviewer.associated_account_id, s.application_response.reviewed_by),
                eq(reviewer.is_primary_for_account, true),
            ),
        )
        .where(eq(s.application_response.application_form_id, form.application_form_id))
        .orderBy(s.application_response.created_at, s.application_response.account_id)
    return [
        {
            questions: form.questions,
            responses: rows.map((r) => ({
                account_id: r.account_id,
                name: r.name ?? '',
                twitter_handle: r.twitter_handle,
                answers: r.answers,
                status: r.status as ApplicationStatus,
                reviewer_name: r.reviewer_name || null,
            })),
        },
        200,
    ]
}

const decideInput = z.strictObject({
    application_id: z.uuid(),
    account_id: z.uuid(),
    status: z.enum(['approved', 'declined']),
})

export async function decideApplication(
    viewerId: string,
    input: unknown,
): Promise<RouteResult<null>> {
    if (!(await hasRole(viewerId, 'application_editor'))) return [null, 403]
    const parsed = decideInput.safeParse(input)
    if (!parsed.success) return [null, 400]
    const { application_id, account_id, status } = parsed.data
    const response = and(
        eq(s.application_response.application_form_id, application_id),
        eq(s.application_response.account_id, account_id),
    )
    // repeating a decision changes nothing, so it doesn't send another email
    const [decided] = await db
        .update(s.application_response)
        .set({ status, reviewed_by: viewerId })
        .where(and(response, ne(s.application_response.status, status)))
        .returning({ email_decision: s.application_response.email_decision })
    if (!decided) {
        return (await db.$count(s.application_response, response)) > 0 ? [null, 200] : [null, 404]
    }
    if (decided.email_decision) {
        try {
            await notifyDecision(application_id, account_id, status)
        } catch (error) {
            console.error('Decision email failed', application_id, account_id, error)
        }
    }
    return [null, 200]
}

async function notifyDecision(
    applicationId: string,
    accountId: string,
    status: 'approved' | 'declined',
) {
    const [form, attendee, [account]] = await Promise.all([
        formById(applicationId),
        primaryAttendee(accountId),
        db
            .select({ email_address: s.account.email_address })
            .from(s.account)
            .where(eq(s.account.account_id, accountId)),
    ])
    if (!form || !attendee || !account) throw new Error('Missing application details')
    await sendMail(decisionEmail(account, attendee.name, form.title, status))
}
