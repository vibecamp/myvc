import { asc, desc, eq, getTableColumns } from 'drizzle-orm'
import { db } from '@/db'
import * as s from '@/db/schema'
import { defineRoute } from '@/lib/define-route'

export const dynamic = 'force-dynamic'

const imageFields = { image_id: s.image.image_id, width: s.image.width, height: s.image.height }

export const { GET } = defineRoute({
    endpoint: '/reference',
    method: 'get',
    requireAuth: false,
    handler: async () => {
        const [festivals, locations, location_categories, images, maps, achievements] =
            await Promise.all([
                db
                    .select({
                        ...getTableColumns(s.festival),
                        time_zone: s.festival_site.time_zone,
                    })
                    .from(s.festival)
                    .innerJoin(
                        s.festival_site,
                        eq(s.festival_site.festival_site_id, s.festival.festival_site_id),
                    )
                    .orderBy(asc(s.festival.start_date)),
                db.select().from(s.location),
                db.select().from(s.location_category).orderBy(s.location_category.sort_order),
                db
                    .select({ location_id: s.location_image.location_id, ...imageFields })
                    .from(s.location_image)
                    .innerJoin(s.image, eq(s.image.image_id, s.location_image.image_id))
                    .orderBy(s.location_image.sort_order),
                db
                    .select(imageFields)
                    .from(s.map)
                    .innerJoin(s.image, eq(s.image.image_id, s.map.image_id))
                    .orderBy(desc(s.map.created_at))
                    .limit(1),
                db
                    .select({
                        achievement_id: s.achievement.achievement_id,
                        description: s.achievement.description,
                        image_id: s.achievement.image_id,
                        cutout_image_id: s.achievement.cutout_image_id,
                    })
                    .from(s.achievement)
                    .orderBy(s.achievement.sort_order),
            ])
        return [
            {
                festivals,
                location_categories,
                map: maps[0] ?? null,
                achievements,
                locations: locations.map((l) => ({
                    ...l,
                    images: images
                        .filter((i) => i.location_id === l.location_id)
                        .map(({ location_id: _, ...i }) => i),
                })),
            },
            200,
        ]
    },
})
