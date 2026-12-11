import Papa from 'papaparse'
import { documentCsvLink, snippetCsvLink, themeCsvLink } from './links'
import data from './state-data.svelte';
import type { Creator, Document, Snippet, Theme } from './types';

interface CSVSnippet {
  id: number;
  snippet_id: string;
  doc_id: string;
  doc_position: number;
  text: string;
  theme_scores: string;
};

interface CSVDocument
{
  id: number
  doc_id: string;
  title: string;
  creator: string;
  text: string;
  theme_scores: string;
}

interface CSVTheme
{
  id: string;
  index: number;
  theme_name: string;
}

const parseCsv = async <CSVType, T>(csvLink: string, mapper: (x: CSVType) => T) => {
  const text = await fetch(csvLink).then((r) => r.text());
  const parseResults = Papa.parse<CSVType>(text, { header: true, dynamicTyping: true, skipEmptyLines: true });
  const results = parseResults.data.map(mapper);

  return results;
}

const snippetParser:(x: CSVSnippet) => Snippet = (csvSnippet: CSVSnippet) => {
  return {
    id: csvSnippet.id,
    snippetId: csvSnippet.snippet_id,
    documentId: csvSnippet.doc_id,
    documentPosition: csvSnippet.doc_position,
    text: csvSnippet.text,
    themeScores: csvSnippet.theme_scores.substring(1, csvSnippet.theme_scores.length - 1).split(',').map(x => Number(x)),
  }
};

const documentParser: (x: CSVDocument) => [Creator, Document] = (csvDocument: CSVDocument) => {
  const creator: Creator = {
    id: 0,
    name: csvDocument.creator,
    documentIds: [csvDocument.id],
    themeScores: []
  };
  
  const document: Document = {
    id: csvDocument.id,
    documentId: csvDocument.doc_id,
    name: csvDocument.title,
    creatorId: creator.id,
    text: csvDocument.text,
    themeScores: csvDocument.theme_scores.substring(1, csvDocument.theme_scores.length - 1).split(',').map(x => Number(x)),
  }

  return [creator, document]
};


const themeParser:(x: CSVTheme) => Theme = (csvTheme: CSVTheme) => {
  return {
    id: csvTheme.id,
    index: csvTheme.index,
    themeName: csvTheme.theme_name,
  }
};

(async () => {
  if (!data.snippets) return;

  data.snippets.push(...await parseCsv(snippetCsvLink, snippetParser));  
  data.themes.push(...await parseCsv(themeCsvLink, themeParser));  
  const creatorDocumentPairs = await parseCsv(documentCsvLink, documentParser);
  data.documents.push(...creatorDocumentPairs.map(([_, document]) => document));
  const creatorCounter: Record<number, number> = {};
  creatorDocumentPairs.forEach(([creator, document], index) => {
    console.log(`Parsing document: ${document.name}`);
    const foundCreatorIndex = data.creators.findIndex((creator2) => {
      return creator.name == creator2.name;
    });

    if (foundCreatorIndex >= 0)
    {
      data.creators.at(foundCreatorIndex)!.documentIds.push(document.id);
      data.documents.at(index)!.creatorId = data.creators.at(foundCreatorIndex)!.id;
      
      creatorCounter[creator.id]++;
      const m = creatorCounter[creator.id];
      // Helper to find the running average
      const y = (w: number, x_m: number) => (1/m)*((m - 1) * w + x_m);

      if (data.creators.at(foundCreatorIndex)!.themeScores.length == 0) {
        data.creators.at(foundCreatorIndex)!.themeScores = document.themeScores;
      } else {
        document.themeScores.forEach((themeScore, i) => {
          const w = data.creators.at(foundCreatorIndex)!.themeScores[i];
          data.creators.at(foundCreatorIndex)!.themeScores[i] = y(w, themeScore);
        });
      }
    }
    else
    {
        creator.id = data.creators.length;
        creator.themeScores = document.themeScores;
        data.creators.push(creator);
        creatorCounter[creator.id] = 0;
    }
  });
})();
