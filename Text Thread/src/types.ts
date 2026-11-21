export interface Snippet {
    snippetId: string;
    documentId: string;
    documentPosition: number;
    text: string;
    themeScores: number[];
};

export interface Document {
    id: string;
    title: string;
    date: Date;
    creatorId: number;
    text: string;
    themeScores: number[];
}

export interface Creator {
    id: number;
    name: string;
    documentIds: string[];
    themeScores: number[];
}

export interface Theme {
    id: string;
    index: number;
    themeName: string;
}
