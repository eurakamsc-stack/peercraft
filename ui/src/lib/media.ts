// A listing holds its cover and four more photos itself; photos 6 to 20 and the videos are
// kept apart so lists of listings stay quick to load.
import type { Api, Product } from "./api";

/** Most photos per listing, cover included. */
export const MAX_PHOTOS = 20;
const INLINE = 4;
type PhotoFields = Pick<Product, "cover_image" | "images" | "more_photos">;

/** Puts photos (data URLs, cover first) where they belong in a listing. */
export async function placePhotos(api: Api, photos: string[]): Promise<PhotoFields> {
  const [cover_image = "", ...rest] = photos.slice(0, MAX_PHOTOS);
  const more_photos = [];
  for (const x of rest.slice(INLINE)) more_photos.push(await api.addMedia(x));
  return { cover_image, images: rest.slice(0, INLINE), more_photos };
}
export async function placeVideos(api: Api, videos: string[]) {
  const out = [];
  for (const x of videos.slice(0, 2)) out.push(await api.addMedia(x));
  return out;
}
/** How many photos a listing has. */
export const photoCount = (p: Product) => (p.cover_image ? 1 : 0) + (p.images?.length ?? 0) + (p.more_photos?.length ?? 0);
