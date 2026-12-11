export interface Snippet {
    id: number;
    snippetId: string;
    documentId: string;
    documentPosition: number;
    text: string;
    themeScores: number[];
};

export interface Document {
    id: number;
    documentId: string;
    name: string;
    creatorId: number;
    text: string;
    themeScores: number[];
}

export interface Creator {
    id: number;
    name: string;
    documentIds: number[];
    themeScores: number[];
}

export interface Theme {
    id: string;
    index: number;
    themeName: string;
}

export interface Scored {
    themeScores: number[];
}

export interface Size {
    width: number;
    height: number;
}

export type SelectableBase = Document | Creator | undefined;
export type SelectableType = 'document' | 'creator';
export type ListItem = SelectableBase & { checked: boolean }

const SELECTABLE_TYPE = {
    DOCUMENT: 'document',
    CREATOR: 'creator',
  }

