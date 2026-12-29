import { asc, eq } from 'drizzle-orm'
import type { Festival } from '@/contract/route-types'
import { db } from '@/db'
import * as s from '@/db/schema'

export const allFestivals = (q: Pick<typeof db, 'select'> = db): Promise<Festival[]> =>
    q
        .select({
            festival_id: s.festival.festival_id,
            festival_name: s.festival.festival_name,
            start_date: s.festival.start_date,
            end_date: s.festival.end_date,
            time_zone: s.festival_site.time_zone,
        })
        .from(s.festival)
        .innerJoin(
            s.festival_site,
            eq(s.festival_site.festival_site_id, s.festival.festival_site_id),
        )
        .orderBy(asc(s.festival.start_date))
