import Papa from 'papaparse'
import { lloomCsvLink } from '../links'

interface RawLloomSnippet {
  doc_id: number;
  text: string;
  concept_id: string;
  concept_name: string;
  concept_prompt: string;
  score: number;
  rationale: string;
  highlight: string;
  concept_seed: string;
};

interface LloomSnippet {
  documentId: number;
  text: string;
  conceptId: string;
  conceptName: string;
  conceptPrompt: string;
  score: number;
  rationale: string;
  highlight: string;
  conceptSeed?: string;
};

let lloomSnippets: LloomSnippet[] = $state([]);

(async () => {
  const text = await fetch(lloomCsvLink).then((r) => r.text());
  const results = Papa.parse<RawLloomSnippet>(text, { header: true, dynamicTyping: true});
  lloomSnippets = results.data.map((raw_lloom_data: RawLloomSnippet) => {
    return {
      documentId: raw_lloom_data.doc_id,
      text: raw_lloom_data.text,
      conceptId: raw_lloom_data.concept_id,
      conceptName: raw_lloom_data.concept_name,
      conceptPrompt: raw_lloom_data.concept_prompt,
      score: raw_lloom_data.score,
      rationale: raw_lloom_data.rationale,
      highlight: raw_lloom_data.highlight,
      conceptSeed: raw_lloom_data.concept_seed,
    }
  });
})();

export const getLloomData = () => {
  return lloomSnippets;
}
