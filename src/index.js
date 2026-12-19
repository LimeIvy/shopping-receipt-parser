import {createLocalParser} from './local-parser.js';
import {extractReceipt,extractReceiptDetailed,formatReceipt,toCSV} from './structured.js';
import {createWorkerParser} from './worker-client.js';

export function createReceiptParser(options={}){
 return options.worker||options.workerFactory?createWorkerParser(options):createLocalParser(options);
}
let shared;
export function parseReceipt(image,options={}){
 shared??=createReceiptParser();return shared.parse(image,options);
}
export async function disposeReceiptParser(){const old=shared;shared=undefined;if(old)await old.dispose()}
export function parseReceiptText(text,options={}){return formatReceipt(extractReceipt(text),options)}
export function parseReceiptTextDetailed(text,blocks){return extractReceiptDetailed(text,blocks)}
export {toCSV};
