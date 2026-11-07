import type { Snippet, Document, Theme, Creator } from './types';

export let snippets: Snippet[] = $state([]);
export let documents: Document[] = $state([]);
export let themes: Theme[] = $state([]);
export let creators: Creator[] = $state([]);

// Useful for assigning since you can't assign directly on imports
export default { snippets, documents, themes, creators };
