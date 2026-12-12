/** Unified CK3 character dossier + context actions. */
import type { Command, GameState } from '../engine/types';
import { getOpinionBreakdown } from '../engine/opinion';
import { evaluateMarriageOffer, ageOf } from '../engine/diplomacy';
import { relationshipBetween, hasFeud } from '../engine/relationships';
import { getIntimidationState } from '../engine/dread';
import { hookOn } from '../engine/hooks';
import { hasJustCause } from '../engine/tyranny';
import { t, type Lang, type StringKey } from '../i18n/strings';
import PortraitSvg from './portraits/PortraitSvg';
import { getSkillBreakdown } from '../engine/skills';
import { computeFertility } from '../engine/fertility';

interface Props {
  state: GameState; lang: Lang; characterId: string;
  onClose: () => void;
  dispatch: (cmd: Command) => void;
}

export default function CharacterActionPanel({ state, lang, characterId, onClose, dispatch }: Props) {
  const character = state.characters[characterId];
  if (!character) return null;
  const ruler = Object.values(state.characters).find(
    (c) => c.alive && c.factionId === state.playerFaction && c.role === 'ruler');
  const opinion = ruler && ruler.id !== characterId
    ? getOpinionBreakdown(state, characterId, ruler.id) : null;
  const rel = ruler ? relationshipBetween(state, ruler.id, characterId) : null;
  const isSpouse = ruler?.spouseIds.includes(characterId);
  const isHostage = (state.hostages ?? []).some((h) => h.characterId === characterId);
  const guardian = (state.guardianships ?? []).find((g) => g.wardId === characterId);
  const feud = ruler ? hasFeud(state, ruler.dynastyId, character.dynastyId) : false;
  const marriage = ruler && ruler.id !== characterId
    ? evaluateMarriageOffer(state, ruler.id, characterId) : null;
  const isPrisoner = state.prisoners.some((p) => p.characterId === characterId);
  const age = ageOf(state, characterId);
  const intimidation = ruler && ruler.id !== characterId
    ? getIntimidationState(state, characterId, ruler.id) : null;
  const myHook = ruler ? hookOn(state, ruler.id, characterId) : undefined;
  const theirHook = ruler ? hookOn(state, characterId, ruler.id) : undefined;
  const knownSecrets = (state.secrets ?? []).filter((secret) =>
    secret.ownerId === characterId && !secret.exposed &&
    ruler && secret.knownBy.includes(ruler.id));
  const name = lang === 'ar' ? character.name.ar : character.name.en;

  return (
    <aside className="hudDrawer dossierPanel" role="dialog" aria-label={t(lang, 'dossier.title')}>
      <header>
        <strong>{t(lang, 'dossier.title')}</strong>
        <button onClick={onClose} aria-label="Close">×</button>
      </header>
      <div className="hudDrawerBody">
        <div className="dossierHead">
          <PortraitSvg character={character} age={age}
            rank={character.role === 'ruler' ? 'ruler' : 'courtier'} size={84}
            opinion={opinion?.total ?? 0} />
          <div>
            <strong>{name}</strong>
            <div>{character.title ? (lang === 'ar' ? character.title.ar : character.title.en) : ''}</div>
            <div>{t(lang, 'dossier.age')}: {age} · {t(lang, 'dossier.office')}:{' '}
              {character.courtOffice ?? t(lang, 'dossier.none')}</div>
            <div>{character.traits.map((trait) =>
              t(lang, `trait.${trait}` as StringKey)).join(' · ')}</div>
            <div className="skillRow">
              {getSkillBreakdown(state, characterId).map((entry) => (
                <span key={entry.skill} className="skillChip"
                  title={`${entry.base} + ${entry.traits}`}>
                  {t(lang, `skill.${entry.skill}` as StringKey)}: {entry.total}
                </span>
              ))}
            </div>
            <div className="relBadges">
              {(character.ckTraits ?? []).map((trait) => (
                <span key={trait} className="relBadge">
                  {t(lang, `trait.${trait}` as StringKey)}</span>
              ))}
              <span className="relBadge">{t(lang, 'fertility.label')}:{' '}
                {Math.round(computeFertility(state, characterId) * 100)}%</span>
              {(state.pregnancies ?? []).some((p) => p.motherId === characterId && p.revealed) && (
                <span className="relBadge">{t(lang, 'trait.pregnant')}</span>)}
            </div>
            {character.gender === 'F' && age >= 16 && ruler && ruler.id !== characterId && (
              <div className="dossierActions">
                <button onClick={() => dispatch({ type: 'visitChambers', partnerId: characterId })}>
                  {t(lang, 'action.visit')}</button>
                <button onClick={() => dispatch({ type: 'seduce', targetId: characterId })}>
                  {t(lang, 'action.seduce')}</button>
                <button onClick={() => dispatch({ type: 'romance', targetId: characterId })}>
                  {t(lang, 'action.romance')}</button>
              </div>
            )}
            <div className="relBadges">
              {rel && <span className="relBadge">{t(lang, `rel.${rel}` as StringKey)}</span>}
              {isSpouse && <span className="relBadge">{t(lang, 'rel.spouse')}</span>}
              {isHostage && <span className="relBadge">{t(lang, 'rel.hostage')}</span>}
              {guardian && <span className="relBadge">{t(lang, 'rel.guardian')}</span>}
              {feud && <span className="relBadge feud">{t(lang, 'rel.feud')}</span>}
              {intimidation && <span className="relBadge">
                {t(lang, `intimidation.${intimidation}` as StringKey)}</span>}
              {myHook && <span className="relBadge">
                {t(lang, `hook.${myHook.tier}` as StringKey)}</span>}
              {theirHook && <span className="relBadge feud">
                {t(lang, `hook.${theirHook.tier}` as StringKey)}</span>}
            </div>
          </div>
        </div>
        {opinion && (
          <div className="opinionBreakdown">
            <strong>{t(lang, 'dossier.opinion')}: {opinion.total > 0 ? '+' : ''}{opinion.total}</strong>
            {opinion.reasons.map((reason, i) => (
              <div key={i} className="opinionRow">
                <span>{t(lang, reason.key as StringKey)}</span>
                <span>{reason.value > 0 ? '+' : ''}{reason.value}</span>
              </div>
            ))}
          </div>
        )}
        {marriage && (
          <div className="opinionBreakdown">
            <strong>{t(lang, 'action.marry')} — {t(lang, 'action.acceptance')}:{' '}
              {marriage.score > 0 ? '+' : ''}{marriage.score}</strong>
            {marriage.reasons.map((reason, i) => (
              <div key={i} className="opinionRow">
                <span>{t(lang, reason.key as StringKey)}</span>
                <span>{reason.value > 0 ? '+' : ''}{reason.value}</span>
              </div>
            ))}
          </div>
        )}
        {knownSecrets.map((secret) => (
          <div key={secret.id} className="opinionRow">
            <span>{t(lang, `secret.${secret.type}` as StringKey)}</span>
            <span>
              <button onClick={() => dispatch({ type: 'blackmail', secretId: secret.id })}>
                {t(lang, 'action.blackmail')}</button>
              <button onClick={() => dispatch({ type: 'exposeSecret', secretId: secret.id })}>
                {t(lang, 'action.expose')}</button>
            </span>
          </div>
        ))}
        <div className="dossierActions">
          {myHook && (
            <button onClick={() => dispatch({ type: 'useHookPayment', targetId: characterId })}>
              {t(lang, 'action.demandPayment')}</button>
          )}
          {!isPrisoner && ruler && ruler.id !== characterId && (
            <button onClick={() => dispatch({ type: 'imprisonCharacter', characterId })}>
              {t(lang, hasJustCause(state, characterId)
                ? 'action.imprisonJust' : 'action.imprisonTyranny')}</button>
          )}
          <button onClick={() => dispatch({ type: 'sendGift', targetId: characterId })}>
            {t(lang, 'action.gift')}</button>
          {ruler && ruler.id !== characterId && (
            <button disabled={!marriage?.accepted}
              onClick={() => dispatch({ type: 'proposeMarriage', proposerId: ruler.id, targetId: characterId })}>
              {t(lang, 'action.marry')}</button>
          )}
          {age >= 6 && age <= 15 && ruler && (
            <button onClick={() => dispatch({ type: 'assignGuardian', wardId: characterId, guardianId: ruler.id })}>
              {t(lang, 'action.guardian')}</button>
          )}
          {character.factionId !== state.playerFaction && (
            <button onClick={() => dispatch({ type: 'demandHostage', fromFaction: character.factionId })}>
              {t(lang, 'action.hostage')}</button>
          )}
          <button onClick={() => dispatch({ type: 'inviteScholar', characterId })}>
            {t(lang, 'action.invite')}</button>
          <button onClick={() => dispatch({ type: 'startScheme', scheme: 'sway', targetId: characterId })}>
            {t(lang, 'action.sway')}</button>
          <button onClick={() => dispatch({ type: 'startScheme', scheme: 'befriend', targetId: characterId })}>
            {t(lang, 'action.befriend')}</button>
          <button onClick={() => dispatch({ type: 'startScheme', scheme: 'assassinate', targetId: characterId })}>
            {t(lang, 'action.assassinate')}</button>
          <button onClick={() => dispatch({ type: 'startScheme', scheme: 'sow_dissent', targetId: characterId })}>
            {t(lang, 'action.dissent')}</button>
          {isPrisoner && (<>
            <button onClick={() => dispatch({ type: 'prisonerAction', characterId, action: 'ransom' })}>
              {t(lang, 'action.ransom')}</button>
            <button onClick={() => dispatch({ type: 'prisonerAction', characterId, action: 'release' })}>
              {t(lang, 'action.release')}</button>
            <button onClick={() => dispatch({ type: 'prisonerAction', characterId, action: 'execute' })}>
              {t(lang, 'action.execute')}</button>
          </>)}
        </div>
      </div>
    </aside>
  );
}
