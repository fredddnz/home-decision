import {ROLE_IDS} from './agent-state.mjs';
import {getPersona} from './persona-copy.mjs';
import {getOfficeCopy} from './office-copy.mjs';

// Presentation only: these helpers read the current project view. They do not
// extract new decision inputs, run analysis, retain personal facts or change it.
const rolesByName = new Map(ROLE_IDS.map(id => [getPersona(id).name.toLowerCase(), id]));
const areaRoles = {market: 'market', finance: 'finance', property: 'property', location: 'location', lifestyle: 'preference', viewing: 'preference'};
const list = value => Array.isArray(value) ? value : [];
const normalized = value => typeof value === 'string' ? value.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim() : '';
const bounded = (value, limit) => {
  const chars = Array.from(typeof value === 'string' ? value.replace(/[\s\u0000-\u001f\u007f]+/g, ' ').trim() : '');
  return chars.length <= limit ? chars.join('') : chars.slice(0, limit - 1).join('') + '…';
};

/** A mixed message still belongs in normal input handling: only pure gratitude
 * may be handled as an expression without submitting a new property input. */
export function getGratitudeResponse(text, selectedRole = 'preference') {
  if (typeof text !== 'string') return null;
  const input = text.normalize('NFKC');
  const signals = [...input.matchAll(/谢谢|多谢|辛苦(?:你们|大家|您|你)?了|\b(?:thanks|thank\s+you)\b/giu)]
    .filter(match => !/\bno[\s,–—-]*$/iu.test(input.slice(0, match.index)));
  if (!signals.length) return null;
  const signal = signals[0];
  const names = [...input.matchAll(/\b(?:Scout|Penny|Oak|Atlas|Mira|Vera)\b/giu)];
  const distance = match => Math.max(signal.index - (match.index + match[0].length), match.index - (signal.index + signal[0].length), 0);
  names.sort((a, b) => distance(a) - distance(b) || a.index - b.index);
  const roleId = names.length ? rolesByName.get(names[0][0].toLowerCase()) : ROLE_IDS.includes(selectedRole) ? selectedRole : 'preference';
  // Only known expressions disappear. Numbers, answers such as "yes", and any
  // substantive remainder keep pure=false so a thank-you cannot eat an input.
  const remainder = input
    .replace(/\b(?:Scout|Penny|Oak|Atlas|Mira|Vera)\b/giu, ' ')
    .replace(/(?:谢谢|多谢)(?:你们|大家|您|你)?(?:的(?:帮忙|帮助|耐心|解释|提醒))?(?:啦|了|啊|哦|呀)?/gu, ' ')
    .replace(/辛苦(?:你们|大家|您|你)?了/gu, ' ')
    .replace(/\b(?:thanks|thank\s+you)(?:\s+(?:(?:so|very)\s+much|a\s+lot))?(?:\s+for\s+(?:(?:all\s+)?your\s+)?(?:help|support|patience|time|everything|that|the\s+(?:explanation|reminder)))?(?:\s+again)?\b/giu, ' ')
    .replace(/[\s\p{P}\p{S}\uFE0F\u200D]/gu, '');
  return {roleId, kind: 'thanks', text: getOfficeCopy(roleId, 'thanks'), pure: remainder.length === 0};
}

const requirements = [
  {key: 'max_commute_minutes', roleId: 'location', min: 1, max: 300, describe: value => `a commute limit of ${value} minutes`},
  {key: 'max_walk_to_transit_minutes', roleId: 'location', min: Number.MIN_VALUE, max: 180, describe: value => `a walk of at most ${value} minutes to public transport`},
  {key: 'min_bedrooms', roleId: 'preference', min: 1, max: 20, integer: true, describe: value => `at least ${value} bedroom${value === 1 ? '' : 's'}`},
  {key: 'min_bathrooms', roleId: 'preference', min: 1, max: 20, integer: true, describe: value => `at least ${value} bathroom${value === 1 ? '' : 's'}`},
  {key: 'min_covered_parking', roleId: 'preference', min: 0, max: 20, integer: true, describe: value => `at least ${value} covered parking space${value === 1 ? '' : 's'}`}
];
const validProject = view => !!view && typeof view.id === 'string' && !!view.id && !view.synthetic;
const belongs = (record, view) => !record?.projectId || record.projectId === view.id;
const excludedStatus = /(?:^|_)(?:stale|expired|withdrawn|missing|unavailable|fixture|synthetic|invalid)(?:$|_)/i;

function sourceLookup(view) {
  const model = view.decision?.model, inputs = model?.inputs;
  const raw = list(view.sources), calculations = list(model?.calculationSources);
  // Public evidence must still participate in the currently evaluated model;
  // a completed report alone does not establish that an old retrieval is fresh.
  const currentPublic = new Set([
    ...list(inputs?.records).map(record => record.sourceId),
    ...list(model?.risk?.sourceIds),
    ...calculations.flatMap(source => list(source.sourceIds))
  ]);
  const excluded = new Set(list(inputs?.excludedSources).map(item => item.sourceId));
  const created = Date.parse(view.createdAt), updated = Date.parse(view.updatedAt);
  const lookup = (id, {chatOnly = false, seen = []} = {}) => {
    if (typeof id !== 'string' || !id || excluded.has(id) || seen.includes(id) || seen.length > 4) return null;
    const matches = [...raw, ...calculations].filter(source => source?.id === id);
    if (matches.length !== 1) return null;
    const source = matches[0];
    if (!belongs(source, view) || source.active === false || source.synthetic || source.fixture || excludedStatus.test(source.status ?? '')
      || source.scope != null && source.scope !== 'current' || !normalized(source.quote)) return null;
    if (chatOnly && source.kind !== 'chat') return null;
    if (['chat', 'document'].includes(source.kind)) {
      if (source.kind === 'document' && source.scope !== 'current') return null;
      const at = Date.parse(source.at);
      if (!Number.isFinite(at) || !Number.isFinite(created) || !Number.isFinite(updated) || at < created || at > updated) return null;
      if (list(inputs?.propertyReports).some(report => report.sourceId === id && (report.scope !== 'current' || report.dateState !== 'current'))) return null;
      return {source, sourceIds: [id]};
    }
    if (source.kind === 'public_data') {
      const at = Date.parse(source.retrievedAt);
      if (!currentPublic.has(id) || !Number.isFinite(at) || !Number.isFinite(updated) || updated < at || updated - at >= 86400000) return null;
      return {source, sourceIds: [id]};
    }
    if (source.kind !== 'calculation' || !calculations.includes(source) || !list(source.sourceIds).length) return null;
    const links = source.sourceIds.map(sourceId => lookup(sourceId, {seen: [...seen, id]}));
    if (links.some(link => !link)) return null;
    return {source, sourceIds: [...new Set(links.flatMap(link => link.sourceIds))]};
  };
  return lookup;
}

function quotedSource(lookup, record, options = {}) {
  const linked = lookup(record?.sourceId, options), quote = normalized(record?.quote);
  return linked && quote && normalized(linked.source.quote).includes(quote) ? linked : null;
}

function savedInput(view, record, lookup, {chatOnly = false} = {}) {
  if (!record || record.valid === false || record.value == null || !belongs(record, view) || excludedStatus.test(record.status ?? '')) return null;
  const same = list(view.decision?.model?.inputs?.records).some(raw => raw.valid !== false && belongs(raw, view)
    && ['key', 'value', 'sourceId', 'quote', 'at', 'status'].every(key => raw[key] === record[key]));
  if (!same) return null;
  const linked = quotedSource(lookup, record, {chatOnly});
  if (!linked || record.at !== (linked.source.at ?? linked.source.retrievedAt)) return null;
  return linked;
}

// This only rejects noncommitments. The selected backend input or explicit
// weighting evidence establishes a preference; this helper never infers one.
function commitmentQuote(source, quote) {
  const full = source.quote.normalize('NFKC'), needle = quote.normalize('NFKC');
  const index = full.toLowerCase().indexOf(needle.toLowerCase());
  const prefix = index < 0 ? '' : full.slice(0, index).split(/[.!?;。！？；\n]/u).at(-1);
  const suffix = index < 0 ? '' : full.slice(index + needle.length).split(/[.!;。！；\n]/u)[0];
  return !/[?？]|\b(?:if|maybe|perhaps|hypothetical|example|suppose|approximately|about|around|uncertain|unsure|not\s+sure|ignore|forget|withdraw|cancel|used\s+to|previously)\b|例如|假设|也许|大约|不确定|撤回|取消|忽略/iu.test(prefix + needle + suffix);
}

function laterUnconfirmedContext(view, source, area, lookup) {
  // Ignored notes do not carry a per-key withdrawal marker in the current view.
  // Prefer a confirmed preference from the latest area discussion, or stay
  // generic. A separate observation in that discussion cannot renew an old cap.
  return list(view.sources).some(later => later.kind === 'chat' && Date.parse(later.at) > Date.parse(source.at)
    && list(later.areas).includes(area) && lookup(later.id, {chatOnly: true}));
}

function requirementMemory(view, lookup) {
  const inputs = view.decision?.model?.inputs, options = [];
  for (const requirement of requirements) {
    const record = inputs?.selected?.[requirement.key];
    if (!record || record.key !== requirement.key || record.status !== 'user_reported' || !Number.isFinite(record.value)
      || record.value < requirement.min || record.value > requirement.max || requirement.integer && !Number.isInteger(record.value)
      || [...list(inputs?.conflicts), ...list(inputs?.unresolved)].some(item => item.key === requirement.key)) continue;
    const linked = savedInput(view, record, lookup, {chatOnly: true});
    if (!linked || !commitmentQuote(linked.source, record.quote) || laterUnconfirmedContext(view, linked.source, record.area, lookup)) continue;
    if (/^\s*\d+(?:\.\d+)?\s*$/u.test(record.quote)) {
      const question = linked.source.personalQuestion;
      if (record.context?.key !== record.key || question?.key !== record.key || !record.context?.questionMessageId
        || record.context.questionMessageId !== question.questionMessageId || record.context.question !== question.question) continue;
    }
    options.push({roleId: requirement.roleId, kind: 'return', text: `Last time: ${requirement.describe(record.value)}. Shall we continue?`, sourceId: record.sourceId, at: Date.parse(linked.source.at)});
  }
  options.sort((a, b) => b.at - a.at);
  if (!options.length) return null;
  const {at, ...memory} = options[0];
  return memory;
}

/** Only current, source-linked confirmed preferences can personalize a return. */
export function getProjectWelcome(view, {returning = false} = {}) {
  if (!returning) return {roleId: 'preference', kind: 'welcome', text: getOfficeCopy('preference', 'welcome')};
  const generic = {roleId: 'preference', kind: 'return', text: 'Welcome back. Shall we take another look at this home?'};
  if (!validProject(view)) return generic;
  const lookup = sourceLookup(view), requirement = requirementMemory(view, lookup);
  if (requirement) return requirement;
  const weighting = view.decision?.weighting;
  const memories = list(weighting?.criteria).flatMap(criterion => {
    const evidence = criterion?.evidence;
    if (!areaRoles[criterion?.id] || !['explicit_chat', 'source_linked_model_review'].includes(evidence?.method)
      || ![0.5, 1, 1.5, 2].includes(criterion.multiplier) || weighting.priorities?.[criterion.id] !== criterion.multiplier) return [];
    const linked = quotedSource(lookup, evidence, {chatOnly: true});
    if (!linked || !belongs(evidence, view) || !commitmentQuote(linked.source, evidence.quote)
      || laterUnconfirmedContext(view, linked.source, criterion.id, lookup)) return [];
    return [{sourceId: evidence.sourceId, quote: evidence.quote, at: Date.parse(linked.source.at)}];
  }).sort((a, b) => b.at - a.at);
  return memories.length ? {roleId: 'preference', kind: 'return', text: `Last time you said: “${bounded(memories[0].quote, 70)}”. Shall we continue?`, sourceId: memories[0].sourceId} : generic;
}

const fingerprint = value => {
  let hash = 2166136261;
  for (const char of JSON.stringify(value)) hash = Math.imul(hash ^ char.codePointAt(0), 16777619);
  return (hash >>> 0).toString(36);
};
const discussionId = (view, kind, data) => `recorded-${kind}-${fingerprint([view.id, data])}`;

function inputDiscussions(view, lookup) {
  const inputs = view.decision?.model?.inputs;
  return list(inputs?.conflicts).flatMap(conflict => {
    if (!areaRoles[conflict?.area] || !conflict.key || inputs?.selected?.[conflict.key] || !belongs(conflict, view)) return [];
    const records = list(conflict.records);
    if (records.length < 2 || records.some(record => record.key !== conflict.key || record.area !== conflict.area || !savedInput(view, record, lookup))) return [];
    const distinct = records.filter((record, index) => records.findIndex(other => JSON.stringify(other.value) === JSON.stringify(record.value)) === index);
    if (distinct.length < 2) return [];
    const excerpts = distinct.slice(0, 2), sourceIds = [...new Set(excerpts.map(record => record.sourceId))];
    return [{id: discussionId(view, 'input', [conflict.key, records.map(record => [record.sourceId, record.value, record.quote])]),
      roleId: areaRoles[conflict.area], kind: 'review', sourceIds,
      text: `Conflicting saved inputs for ${bounded(conflict.label || conflict.key, 45)}: “${bounded(excerpts[0].quote, 100)}” / “${bounded(excerpts[1].quote, 100)}”. This still needs clarification.`}];
  });
}

function currentReport(view) {
  const report = view.analysis, last = list(view.history).at(-1);
  // Mutations retain old reports. An installation revision and timestamp are
  // the current view's proof of which saved report belongs to these inputs.
  return report && belongs(report, view) && ['complete', 'partial'].includes(report.state) && !view.calculationRulesChanged
    && typeof report.inputSignature === 'string' && !!report.inputSignature && Number.isInteger(view.revision)
    && last?.kind === 'multi_agent_analysis' && last.revision === view.revision && last.at === report.completedAt ? report : null;
}

function reportDiscussions(view, lookup) {
  const report = currentReport(view);
  if (!report) return [];
  const verifier = list(report.agents).filter(agent => agent.id === 'verification' && agent.state === 'complete');
  if (verifier.length !== 1) return [];
  const reviews = list(verifier[0].rawOutput?.reviews), rows = [];
  for (const agent of list(report.agents)) {
    if (!ROLE_IDS.includes(agent.id) || agent.id === 'verification' || agent.state !== 'complete' || !belongs(agent, view)) continue;
    for (const target of ['claim', ...(agent.id === 'preference' ? ['priority'] : [])]) {
      const retained = list(target === 'claim' ? agent.claims : agent.priorities);
      for (const candidate of retained) {
        if (!Number.isInteger(candidate.index) || candidate.index < 0 || !belongs(candidate, view)
          || retained.filter(item => item.index === candidate.index).length !== 1
          || target === 'claim' && (!['fact', 'inference'].includes(candidate.kind) || candidate.review !== 'conflict')
          || target === 'priority' && (!areaRoles[candidate.area] || !['lower', 'normal', 'important', 'top'].includes(candidate.level))) continue;
        // Index is the original raw-output index, not a filtered array position.
        const matches = reviews.filter(review => review.agent === agent.id && review.target === target && review.index === candidate.index);
        if (matches.length !== 1 || matches[0].verdict !== 'conflict' || !normalized(matches[0].reason) || !belongs(matches[0], view)) continue;
        const linked = quotedSource(lookup, candidate, {chatOnly: target === 'priority'});
        if (!linked || candidate.quote.trim().length < 12 || linked.sourceIds.length > 4
          || target === 'priority' && !commitmentQuote(linked.source, candidate.quote)) continue;
        const label = `${getPersona(agent.id).name} has conflicting saved ${target === 'claim' ? 'report wording' : 'priority advice'}`;
        const statement = target === 'claim' ? candidate.text : candidate.quote;
        if (!normalized(statement)) continue;
        rows.push({id: discussionId(view, 'analysis', [report.jobId, report.completedAt, agent.id, target, candidate.index, candidate.sourceId]),
          roleId: 'verification', kind: 'review', sourceIds: linked.sourceIds,
          text: bounded(`${label}: “${bounded(statement, 100)}”. Review record: “${bounded(matches[0].reason, 145)}”. Source excerpt: “${bounded(candidate.quote, 65)}”.`, 360)});
      }
    }
  }
  return rows;
}

/** Durable discussion is a projection of saved disagreements, never invented
 * conversational turns. Hosts can use the stable IDs when rendering a project. */
export function getRecordedDiscussion(view) {
  if (!validProject(view)) return [];
  const lookup = sourceLookup(view);
  const rows = [...inputDiscussions(view, lookup), ...reportDiscussions(view, lookup)];
  return rows.filter((row, index) => rows.findIndex(other => other.id === row.id) === index).slice(0, 8);
}
