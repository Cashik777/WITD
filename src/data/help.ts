// Questions on the /help page, in order. The wording is in the translation
// files under help.items.<id>.q and .a, and every figure in an answer is
// filled in from src/lib/store.ts, so a policy change there is a change here.
export const HELP_SECTIONS: { id: string; items: string[] }[] = [
  { id: 'shipping', items: ['cost', 'dispatch', 'transit', 'where', 'track', 'customs'] },
  { id: 'returns', items: ['window', 'how', 'postage', 'exchange', 'damaged', 'refund'] },
  { id: 'payment', items: ['currency', 'secure', 'code'] },
  { id: 'clothes', items: ['size', 'colors', 'care'] },
]
