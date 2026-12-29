// Pure scope completion policy; the timer's day and community's day differ.
import { DABIEYE, GAME_INDEX, checkinTargets } from './config.js'
import { dayKey } from './tz.js'

export function communityDay(now) {
  return dayKey(new Date(now), 'Asia/Shanghai')
}

// A saved calendar label can be from a different time zone. Old receipts
// without a timestamp have only their explicit date to go by.
function onGameDay(record, date, timezone) {
  if (record?.at == null) return record?.date === date
  return Number.isFinite(record.at) && Number.isFinite(new Date(record.at).getTime())
    && dayKey(new Date(record.at), timezone) === date
}

// Legacy receipts and restored per-game records use the same allowlist.
export function gameCheckinRecord(outcome, { at, date }) {
  if (!['signed', 'already', 'no-role'].includes(outcome)) return null
  if (at == null) return typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) ? { outcome, date } : null
  return Number.isFinite(at) && at >= 0 && Number.isFinite(new Date(at).getTime()) ? { outcome, at } : null
}

// Keep at most one confirmation per game. A different time zone may make a
// previous confirmation current again, so never persist the filtered view.
export function latestGameCheckins(runtime) {
  if (runtime.gameCheckins) return runtime.gameCheckins.byGame
  const record = runtime.lastResult // Pre-upgrade state has only the last batch.
  if (!Array.isArray(record?.results)) return {}
  const byGame = {}
  for (const item of record.results) {
    if (!GAME_INDEX.has(item?.game)) continue
    const entry = gameCheckinRecord(item.outcome, record)
    if (entry) byGame[item.game] = entry
  }
  return byGame
}

export function gameCheckinsForDay(runtime, date, timezone) {
  return Object.fromEntries(Object.entries(latestGameCheckins(runtime)).filter(([, item]) => onGameDay(item, date, timezone)))
}

function communitySignedToday({ runtime, accountId, now }) {
  const community = runtime.community
  const signed = community?.signedDays?.[DABIEYE.id]
  return accountId !== null && community?.accountId === accountId
    && signed?.day === communityDay(now) && Number.isFinite(signed.at)
}

export function pendingCheckin(input, byGame) {
  const { config, runtime, now } = input
  byGame ??= gameCheckinsForDay(runtime, dayKey(now, config.timezone), config.timezone)
  const { gameIds, dabieye } = checkinTargets(config)
  const communityPending = dabieye && !communitySignedToday(input)
  const missing = gameIds.filter(id => !byGame[id])
  // An empty selection or only games without roles must never claim success.
  if (!dabieye && gameIds.every(id => byGame[id]?.outcome === 'no-role')) {
    return { gameIds, dabieye: false, complete: false }
  }
  return { gameIds: missing, dabieye: communityPending, complete: !missing.length && !communityPending }
}

export function completedScopes({ config, runtime, accountId, now }) {
  const date = dayKey(new Date(now), config.timezone)
  const { gameIds, dabieye } = checkinTargets(config)
  const record = runtime.lastResult
  const byGame = gameCheckinsForDay(runtime, date, config.timezone)
  // First binding ends automatic processing but is still manually retryable.
  const gamesComplete = gameIds.length > 0 && gameIds.every(id => byGame[id] ||
    (record?.ok === true && onGameDay(record, date, config.timezone) && Array.isArray(record.results)
      && record.results.some(item => item?.game === id && item.outcome === 'first-bind')))
  const communityComplete = dabieye && communitySignedToday({ runtime, accountId, now })
    && dayKey(new Date(runtime.community.signedDays[DABIEYE.id].at), config.timezone) === date
  return { games: gamesComplete, community: Boolean(communityComplete) }
}

export function effectiveLastRunDate(input) {
  const { config, runtime, now } = input
  const date = dayKey(new Date(now), config.timezone)
  if (runtime.scheduleLastAttemptDate === date) return date
  const enabled = []
  const complete = completedScopes(input)
  const { gameIds, dabieye } = checkinTargets(config)
  if (gameIds.length > 0) enabled.push(complete.games)
  if (dabieye) enabled.push(complete.community)
  return enabled.length > 0 && enabled.every(Boolean) ? date : null
}
