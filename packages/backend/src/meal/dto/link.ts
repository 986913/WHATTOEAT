/** Photo and video links are optional: missing, null or '' all mean "no link". */
export const isLinkGiven = (_obj: object, value: unknown) =>
  value !== undefined && value !== null && value !== '';
