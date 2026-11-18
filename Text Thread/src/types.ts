export interface Snippet {
    snippetId: number;
    documentId: number;
    documentPosition: number;
    text: string;
    themeScores: number[];
};

export interface Document {
    id: number;
    title: string;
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
