export function pickPalette(pixels:Uint8ClampedArray):string[] | null
export function artworkSources(metadata:{src:string,sizes?:string}[],thumb?:Partial<HTMLImageElement>,poster?:Partial<HTMLImageElement>):string[]
export function paintAmbience(src:string,canvas:HTMLCanvasElement,root:HTMLElement,show?:(image?:HTMLImageElement)=>void,fallback?:string):()=>void
