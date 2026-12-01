# Navigation

Where a visitor is in the application and where they can go. The site, the
docs and the console are pages of one application; the browser's address bar
and back button speak for the same state the machine keeps.

## Domain

### Pages and console sections

Every page a visitor can open. Home links to Chat, Image, and Video in one
consumer workspace. Models contains the catalog and pricing for those models.
A console page is one of its sections, and Admin can name
an area. `Model` carries its provider and model ID and `Doc` carries its slug.
`Verify` is the receipt inspector. Its pasted or uploaded receipt stays in
the form. `Contact` is the contact page. Retired Inference and Journal URLs
show the missing-page recovery screen. Old pricing links open the rates and
request estimator on Models.

```quint
type Section =
  | Chat | Catalog | Keys | Usage | Logs | Batch
  | Billing | Teams | Referrals | Support | Settings | Admin

type ComposerMode = Text | Image | Video

type Page =
  | Home | ConsumerChat({ mode: ComposerMode })
  | Models | Model({ provider: str, model: str })
  | Status | Privacy | Terms | Verify | Contact
  | Docs | Doc({ slug: str })
  | Console({ section: Section, area: str })
  | Unknown

type Nav = { page: Page, back: List[Page] }
```

### Navigation starts on the home page with nowhere to go back to

```quint
pure val initial: Nav = { page: Home, back: List() }
```

```quint
pure val pageValues = Set(
  Home, ConsumerChat({ mode: Text }), ConsumerChat({ mode: Image }), ConsumerChat({ mode: Video }),
  Models, Status, Privacy, Terms, Verify, Contact,
  Docs,
  Model({ provider: "deepseek-ai", model: "DeepSeek-V4.1" }),
  Doc({ slug: "quickstart" }),
  Console({ section: Chat, area: "" }), Console({ section: Admin, area: "crm" }),
  Unknown,
)
```

## Story: Move around

> As a visitor, I want to open pages and find my way back, so that I can read
> the site, the docs and my console without getting lost.

### Any page can be opened

Opening a page remembers the page it left, so going back is possible. The
address bar, a link and the console's own navigation all open pages.

```quint
pure def open(n: Nav, page: Page): Nav = { page: page, back: List(n.page).concat(n.back) }
```

### Going back is possible only after opening a page

```quint
pure def canBack(n: Nav): bool = n.back.length() > 0

pure def back(n: Nav): Nav =
  if (n.back.length() > 0) { page: n.back.head(), back: n.back.tail() } else n
```

### Opening a page puts the prior page first in the back history

```quint
pure def stepOpensThePage(before: Nav, via: str, after: Nav): bool =
  via != "open" or (after.back.length() > 0 and after.back.head() == before.page)
```

### Opening then going back returns where it started

```quint
pure def lawOpenThenBackReturns(n: Nav, page: Page): bool =
  back(open(n, page)) == n
```

### Going back twice needs two pages opened

```quint
pure def sometimesDeeperThanOne(n: Nav): bool = n.back.length() >= 2
```

## Story: Create from one composer

> As a visitor, I want to open Chat, Image, or Video from Home or change the
> tool in the message composer, so that I can use one workspace for creating.

The same draft stays in the composer when changing tools. The workspace shows
generation status, recovery actions, and completed media with the conversation.
Pending generations show elapsed time, measured from submission for a reopened
video job. A creator can leave Chat while an accepted video job continues
and return to the same running job.
Search docs is an explicit read-only tool and returns links from the public
documentation. Video requires a configured provider and an accepted quote.

### Each composer tool has a link that reopens it

Chat is the default. Image and Video use distinct mode names, so a copied
link and browser Back restore the intended tool.

```quint
pure def modeSlug(mode: ComposerMode): str =
  match mode { | Text => "" | Image => "image" | Video => "video" }

pure def modeFromSlug(slug: str): ComposerMode =
  if (slug == "image") Image else if (slug == "video") Video else Text

pure def lawComposerLinkReopensMode(mode: ComposerMode): bool =
  modeFromSlug(modeSlug(mode)) == mode
```

## Story: Reopen my generated media

> As a signed-in creator, I want one collapsible sidebar with Chats and
> Gallery tabs so I can reopen a conversation or preview and download the
> images and videos my wallet generated.

### Gallery retention follows the workspace history choice

The gallery keeps up to twelve recent images for one hour and links to
ready, unexpired video jobs. A generation started with history off is never
added. Turning history off also hides saved media until the choice is
turned back on. Clearing chat history removes the gallery's references and
saved images and generation details without changing video delivery,
validity, or billing. New retained items keep their prompt and model for
the preview, plus the chosen length for video. Older items can open without
those details. The gallery never stores provider URLs.

```quint
pure def keepsGalleryMedia(historyAtStart: bool, historyNow: bool, startedAt: int, clearedAt: int): bool =
  historyAtStart and historyNow and startedAt > clearedAt
```

### Only the active wallet can reopen unexpired gallery media

The server binds the list, preview details, and media responses to the
authenticated wallet. Details are read only for the selected entry and
share its history and expiry rules. The preview displays the original
generation time. Videos also keep their existing age confirmation and
settlement checks. On a small screen, both sidebar tabs share a dismissible
drawer.

```quint
pure def galleryMediaVisible(owner: str, wallet: str, now: int, expiresAt: int): bool =
  wallet != "" and owner == wallet and now < expiresAt
```
