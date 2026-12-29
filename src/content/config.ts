import { z, defineCollection } from "astro:content";

function removeDupsAndLowerCase(array: string[]) {
	if (!array.length) return array;
	const lowercaseItems = array.map((str) => str.toLowerCase());
	const distinctItems = new Set(lowercaseItems);
	return Array.from(distinctItems);
}

const post = defineCollection({
	type: "content",
	schema: ({ image }) =>
		z.object({
			title: z.string().max(1200),
			announcementTitle: z.string().min(1).max(1200).optional(),
			description: z.string().min(15).max(160),
			publishDate: z
				.string()
				.or(z.date())
				.transform((val) => new Date(val)),
			updatedDate: z
				.string()
				.optional()
				.transform((str) => (str ? new Date(str) : undefined)),
			coverImage: z
				.object({
					src: image(),
					alt: z.string(),
				})
				.optional(),
			draft: z.boolean().default(false),
			tags: z.array(z.string()).default([]).transform(removeDupsAndLowerCase),
			ogImage: z.string().optional(),
			paper: z
				.object({
					arxiv: z.string().regex(/^\d{4}\.\d{4,5}v[1-9]\d*$/),
					writtenDate: z.coerce.date(),
					publishedUrl: z.string().url().optional(),
					codeUrl: z.string().url().optional(),
				})
				.optional(),
		}),
});

export const collections = { post };
