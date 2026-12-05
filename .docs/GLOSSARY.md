# UI Factory

An app shell whose features (Search, Assistant) are switched on per user by a Manifest.

## Search

**Search session**:
One ongoing search in one place on screen: its current **Query** and the **Search state** it shows. It is
independent of the URL; a page may choose to mirror its **Query** there.
_Avoid_: search context, search provider

**Query**:
The text a **Search session** is searching for. An empty **Query** means no search.
_Avoid_: search term, `q`

**Search state**:
What a **Search session** tells the user: the prompt, results, no results, or that the search failed, and whether
a search is running.
_Avoid_: search status, view state
