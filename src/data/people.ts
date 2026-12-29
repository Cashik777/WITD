// "People of WITD" on the homepage. Real photos of real customers, used with
// their permission. While this list is empty the section doesn't exist on the
// page. Never fill it with stock photos or generated people.
export interface WitdPerson {
  photo: string
  alt: string
  name?: string
  productSlug?: string
}

export const PEOPLE: WitdPerson[] = []
