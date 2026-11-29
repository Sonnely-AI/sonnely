// spec/app/support.md, "Text length is a nonnegative count"
import { opaque, parseState } from "../gen/app__support.ts";

opaque.textLength = (text) => text.length;

export { parseState as parseSupportState };
