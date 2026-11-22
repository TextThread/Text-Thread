export interface Snippet {
    snippetId: number;
    documentId: number;
    documentPosition: number;
    text: string;
    themeScores: number[];
};

export interface Document {
    id: number;
    name: string;
    date: Date;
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

