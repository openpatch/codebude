// What project-assets.js, project-files.js and project-export.js know of the IDE. index.js provides it.

/**
 * What there is (read again each time):
 * @typedef {object} Host
 * @property {object} type the type of the project, see types.js @property {boolean} isJava @property {string | null} name
 * @property {object} text the words of the IDE, see text.js
 * @property {object} jaja what compiles and runs, or null
 * @property {ShadowRoot} root @property {boolean} isPage the IDE is a full page @property {object} editor
 * @property {Record<string, string>} files texts by path @property {Record<string, Uint8Array | string | URL>} assets all other files
 * @property {Map<string, Uint8Array>} written what programs have written @property {Set<string>} hidden @property {Set<string>} locked
 * @property {string} folder where the program looks for its files
 * @property {string | null} current the file that is shown @property {string[]} opened the tabs @property {Set<string>} sourceOf files shown as text although they have a preview
 * @property {object[]} errors @property {string | object | (string | object)[] | null} assetLibrary
 *
 * Paths:
 * @property {() => string[]} visible what the reader sees @property {(paths: string[]) => string | null} first which of them is shown first
 * @property {(path: string) => string} whole of a sprite its folder @property {(path: string) => boolean} isSprite @property {(path: string) => boolean} isStage
 * @property {(path: string) => string} freeName with a number, if there is one like it @property {(path: string, own?: string[]) => string | null} checkPath what is wrong with it
 * @property {() => string} chosenFolder @property {(folder: string) => string} packageOf
 * @property {(withTests?: boolean) => Record<string, string>} sources @property {() => Promise<Map<string, unknown>>} contents
 *
 * What it does:
 * @property {(...actions: string[]) => boolean} may whether readers may "create", "upload", "rename" or "delete"
 * @property {(question: object) => Promise<string | null>} ask @property {(text: string) => void} status @property {(id: string, text: string) => void} addStyle
 * @property {() => Promise<void>} flush keeps what editors still hold @property {(path: string | null) => void} showFile
 * @property {(program: object) => Promise<void>} showErrors @property {() => void} changed after every change of files
 */

export {};
