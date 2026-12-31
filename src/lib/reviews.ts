// Reviews of a piece, written by people whose order proves they own it
// (server/src/routes/reviews.ts). There are none until somebody writes one.
export interface Review {
  id: string
  author: string
  rating: number
  fit: 'small' | 'true' | 'large' | null
  body: string
  size: string
  color: string
  createdAt: string
}

export const averageRating = (reviews: Pick<Review, 'rating'>[]) =>
  Math.round((reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length) * 10) / 10
