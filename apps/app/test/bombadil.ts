// spec/app/nav.md, "Navigation starts on the home page with nowhere to go back to"
import { always, now } from "@antithesishq/bombadil";
import { extract } from "@antithesishq/bombadil/browser";
export * from "@antithesishq/bombadil/browser/defaults";

const landmark = extract(
  ({ document }) =>
    document.contentType !== "text/html" ||
    document.querySelector("main, [role='main'], header, nav") !== null,
);

export const alwaysShowsALandmark = always(now(() => landmark.current));
