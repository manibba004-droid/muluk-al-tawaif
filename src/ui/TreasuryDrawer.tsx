/** Diwan al-Mal: monthly ledger, fiscal levers, provincial estates. */
import type { Command, GameState } from '../engine/types';
import { computeMonthlyBudget } from '../engine/treasury';
import { produceOf, zoneOf } from '../engine/agriculture';
import { remittanceEfficiency } from '../engine/governors';
import { t, type Lang, type StringKey } from '../i18n/strings';

export default function TreasuryDrawer({ state, lang, dispatch, provinceName }: {
  state: GameState; lang: Lang; dispatch: (cmd: Command) => void;
  provinceName: (lang: Lang, id: string) => string;
}) {
  const budget = computeMonthlyBudget(state, state.playerFaction);
  const me = state.factions[state.playerFaction]!;
  const fmt = (value: number) => value.toFixed(1);
  const row = (key: StringKey, value: number) => (
    <p key={key} className="budgetRow">
      <span>{t(lang, key)}</span><span>{fmt(value)}</span>
    </p>
  );
  const loans = (state.loans ?? []).filter((loan) => loan.factionId === state.playerFaction);
  const owned = Object.values(state.provinces)
    .filter((p) => p.owner === state.playerFaction);
  return (
    <div className="treasuryDrawer">
      <h3>{t(lang, 'treasury.title')}</h3>
      {row('budget.kharaj', budget.kharaj)}
      {row('budget.suq', budget.suq)}
      {row('budget.customs', budget.customs)}
      {row('budget.pariasIn', budget.pariasReceived)}
      {row('budget.income', budget.income)}
      {row('budget.maa', -budget.maaUpkeep)}
      {row('budget.campaign', -budget.campaign)}
      {row('budget.salaries', -budget.courtSalaries)}
      {row('budget.pariasOut', -budget.pariasPaid)}
      {row('budget.interest', -budget.loanInterest)}
      {row('budget.expenses', -budget.expenses)}
      {row('budget.net', budget.net)}
      {row('budget.treasury', me.treasury)}
      <p className="harvestBanner">
        {t(lang, 'budget.harvest')}: {fmt(budget.projectedAutumnHarvest)}
      </p>
      <p>
        {(['lenient', 'standard', 'harsh'] as const).map((policy, index) => (
          <button key={policy} className={me.taxRate === index ? 'active' : ''}
            onClick={() => dispatch({ type: 'setTaxPolicy', policy })}>
            {t(lang, `tax.${policy}` as StringKey)}
          </button>
        ))}
      </p>
      <p>
        <button disabled={loans.length >= 2}
          onClick={() => dispatch({ type: 'borrowLoan', amount: 250 })}>
          {t(lang, 'loan.borrow250')}</button>
        <button disabled={loans.length >= 2}
          onClick={() => dispatch({ type: 'borrowLoan', amount: 500 })}>
          {t(lang, 'loan.borrow500')}</button>
        <button disabled={!loans.length}
          onClick={() => dispatch({ type: 'repayLoan' })}>
          {t(lang, 'loan.repay')}</button>
      </p>
      <p>{t(lang, 'loan.active')}: {loans.map((loan) =>
        `${loan.principal} (${fmt(loan.principal * 0.007)}/mo)`).join(' · ') || '0'}</p>
      <p>
        <button onClick={() => dispatch({ type: 'debaseDinars' })}>
          {t(lang, 'debase.button')}</button>
        <span> {t(lang, 'debase.warning')}</span>
      </p>
      {owned.map((province) => {
        const pop = state.provincePop?.[province.id];
        const upgrades = state.provinceUpgrades?.[province.id];
        return (
          <p key={province.id}>
            <button onClick={() => window.dispatchEvent(
              new CustomEvent('muluk:flyTo', { detail: province.id }))}>
              {provinceName(lang, province.id)}</button>
            {' '}{t(lang, `produce.${produceOf(province.id)}` as StringKey)}
            {' · '}{t(lang, `weather.${state.weather?.[zoneOf(province.id)] ?? 'normal'}` as StringKey)}
            {' · '}{pop ? (pop.rural + pop.urban).toLocaleString() : ''}
            {' · '}Acequia {upgrades?.irrigation ?? 0}/Noria {upgrades?.noria ?? 0}
            {' · '}{Math.round(remittanceEfficiency(state, province.id) * 100)}%
          </p>
        );
      })}
    </div>
  );
}
