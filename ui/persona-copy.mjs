// Pure presentation copy. Selection changes guidance; the caller owns text rendering.
import {getOfficeCopy} from './office-copy.mjs';
const ids = ['market', 'finance', 'property', 'location', 'preference', 'verification'];
const en = [
  ['Scout','Market comparison','Curious and enthusiastic: keeps asking prices distinct from recorded sales.',"Let’s check what actually sold.",'Which recent sale would you like to compare?','AI helper for price references; a listing is not a confirmed sale.','Scout can help clarify which price reference you mean.'],
  ['Penny','Funds and costs','Relaxed but precise: checks units and included costs, one step at a time.',"Let’s check the monthly picture.",'Does your monthly amount include insurance, rates and maintenance?','AI helper for cost assumptions; no loan approval or personal financial advice.','Penny can help clarify the units and scope of your costs.'],
  ['Oak','Property reports','Practical and protective: asks for exact wording and keeps unknowns open.',"Let’s look a little closer.",'Is this a concern, your observation, or wording from a report?','AI helper for report wording; a note is not a building inspection or a safety finding.','Oak can help distinguish a concern from an observation or report excerpt.'],
  ['Atlas','Daily routes','Patient, with dry humour: asks about everyday journeys before drawing conclusions.',"Let’s put this in context.",'Which daily trip matters most to you?','AI helper for daily travel context; check each source’s date and scope. This guide does not verify travel times or school eligibility.','Atlas can help clarify your daily travel context.'],
  ['Mira','Lifestyle and viewing','Warm and attentive: notices the everyday needs that make a place feel like home.','What would make this feel like home?','When you picture an ordinary weekday here, what matters most?','AI helper for lifestyle priorities and viewing impressions; these are separate from property facts.','Mira can help clarify a personal priority or viewing impression.'],
  ['Vera','Cross-area evidence review','Precise about sources: traces the wording and leaves conflicts visible.',"Let’s trace that back to a source.",'Where did this exact wording come from?','AI helper for cross-area source review; no authenticity certification and no seventh score.','Vera can help identify the original source of a statement.']
];
const fields = ['name','roleLabel','trait','catchphrase','question','help','handoff'];
export function getPersona(roleId) {
  const index = ids.indexOf(roleId);
  if (index < 0) throw new RangeError('Choose one of the six AI helper roles.');
  return Object.fromEntries(fields.map((key, i) => [key, en[index][i]]));
}

/** Direct, appearance-only confirmation shared by visible and spoken cues. */
export function getAppearanceResponse(roleId, {undo = false, variant = 0} = {}) {
  getPersona(roleId);
  return getOfficeCopy(roleId, undo ? 'undo' : 'appearance', {variant});
}
