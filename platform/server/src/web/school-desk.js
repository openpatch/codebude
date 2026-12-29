// What the parts of the school (school-gallery.js, school-collections.js) get from school.js.

/**
 * What there is (read again each time):
 * @typedef {object} Desk
 * @property {object} app what app.js lends @property {object} T the words, see school-words.js
 * @property {object | null} user who is logged in @property {boolean} isGuest @property {boolean} isStudent
 * @property {object | null} store the projects on the server
 * @property {string} shownName what the page is about, for the title of the window
 *
 * @property {(method: string, address: string, body?: object) => Promise<any>} call asks the server
 * @property {(job: () => any) => Promise<any>} attempt does it, and says what went wrong; then the answer is undefined
 * @property {(isQuiet?: boolean) => Promise<void>} draw draws the page again
 * @property {(code: string) => string} words for a problem @property {() => Promise<void>} again asks for the login: the session is over
 * @property {(question: object) => Promise<any>} ask a dialog with fields: { id: value }, or null
 * @property {(field: object) => HTMLElement} input @property {(field: object, input: HTMLElement) => HTMLElement} labelled
 * @property {(text: string, onclick: () => void, className?: string) => HTMLElement} button
 * @property {(id: string, pseudonym: string) => string} nameOf the real name, if this browser knows it
 * @property {() => object} galleryLabels @property {(ide: HTMLElement) => Promise<void>} ready
 * @property {(keys: object[], more?: object) => Promise<void>} showGit
 */

export {};
