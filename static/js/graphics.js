// Graphics tab: theFPLkiwi's weekly graphics (reproduced from FPL_viz.xlsx), drawn from the same points table
//   1. next GW's projected points if they play (ConPts), players with P(app) > 10%
//   2. planning points over the horizon (decayed xPts, +2 per no-show)
//   3. top projected points if they play in each of the next 6 GWs, with a gap per point dropped
//   4-6. league tables: current, projected final, clean season (all 38 games projected)
//   7. next GW's games: expected goals, npxG and clean-sheet chance per side
//   (4-7 from data/tables_*.json, fpl_model's build_league_tables.py, named in latest.json "tables")
// Each graphic is an HTML table on the workbook's cell grid: name/points column pairs, 30 rows per column. Every
// name column takes the width of the widest name (or heading) in any of the three graphics.

const G = { loaded: false, rows: [], gws: [] }

const PLANNING_DECAY = 0.88     // the model's planning_gw_decay (fpl_model/config/factors.csv); quoted in the explainer
const APP_THRESHOLD = 0.10      // tables 1 and 3: leave out a player whose chance of playing that GW is 10% or less
const ROWS = 30

// cell backgrounds by team: TEAM_FILL / team_fill, shared with the projections table (index.js)

// one column per block of up to 30 players: [position, first rank, last rank, heading]
const POS_COLUMNS = [
    ['GKP', 1, 20, '📊 GK top 20'],
    ['DEF', 1, 30, '🛡️ DEF 1-30'],
    ['DEF', 31, 60, '🛡️ DEF 31-60'],
    ['MID', 1, 30, '⚽ MID 1-30'],
    ['MID', 31, 60, '⚽ MID 31-60'],
    ['FWD', 1, 25, '🎯 FWD top 25'],
]

// six name + points column pairs
const COLGROUP = '<colgroup>' + '<col class="c-nm"><col class="c-pt">'.repeat(6) + '</colgroup>'

// the Fantasy Premier League logo, assembled from its parts so it stays sharp at any size: 'Fantasy' as text in
// Radikal Bold (the nearest public font to Premier Sans), the lion, and 'Premier' / 'League' stacked (cut from
// the Premier League logo)
const fpl_mark = kind => `<div class="fpl-mark ${kind}">
    <span class="fpl-fantasy">Fantasy</span>
    <div class="fpl-pl"><img class="fpl-lion" src="static/img/pl_lion.png" alt="">
        <div class="fpl-words"><img class="fpl-premier" src="static/img/pl_premier.png" alt="Premier">
        <img class="fpl-league" src="static/img/pl_league.png" alt="League"></div></div></div>`

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

// a player's name + points cells, filled in their team's colour; ' dotted' marks the second column of a position
function player_cells(p, value, crown, edge) {
    let fill = `background:${team_fill(p.team)}`
    let name = (crown ? '👑 ' : '') + p.name
    return `<td class="nm${edge}" style="${fill}">${esc(name)}</td><td class="pt" style="${fill}">${value.toFixed(2)}</td>`
}

// graphics 1 and 2: positions in columns, sorted by points; the GK and FWD columns end early, leaving
// the corners for the logos and the explainer
function position_graphic(title_gw, key, eligible, explainer, cls) {
    let lists = POS_COLUMNS.map(([pos, a, b]) =>
        _.orderBy(G.rows.filter(r => r.pos === pos && eligible(r)), key, 'desc').slice(a - 1, b))
    let top = _.max(_.flatten(lists).map(key))
    let head = POS_COLUMNS.map(([pos, a, b, h], c) =>
        `<th colspan="2" class="${c === 2 || c === 4 ? 'dl' : ''}${c === 1 || c === 3 ? ' dr' : ''}">${esc(c === 0 ? title_gw + ' ' + h : h)}</th>`
    ).join('')
    let body = ''
    for (let i = 0; i < ROWS; i++) {
        body += '<tr>'
        lists.forEach((list, c) => {
            let edge = c === 2 || c === 4 ? ' dl' : ''
            let p = list[i]
            if (p) { body += player_cells(p, key(p), key(p) === top, edge); return }
            // corners: GK column from row 21 (kiwi, handle, explainer), FWD column from row 26 (FPL logo)
            if (i === list.length && c === 0)
                body += `<td colspan="2" rowspan="${ROWS - i}" class="corner${edge}"><div class="corner-stack">
                    <img class="corner-kiwi" src="static/img/kiwi.png" alt="theFPLkiwi logo">
                    <div class="corner-handle">@theFPLkiwi</div>
                    <div class="corner-text">${esc(explainer)}</div></div></td>`
            else if (i === list.length && c === POS_COLUMNS.length - 1)
                body += `<td colspan="2" rowspan="${ROWS - i}" class="corner corner-fpl${edge}">${fpl_mark('stacked')}</td>`
            else if (i < list.length || (c !== 0 && c !== POS_COLUMNS.length - 1))
                body += `<td class="nm empty${edge}"></td><td class="pt empty"></td>`
        })
        body += '</tr>'
    }
    return `<table class="viz ${cls}">${COLGROUP}<thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`
}

// graphic 3: each GW's best projected points if they play; when a player is more than a point behind the one
// above, blank rows go in first, one per extra point (gap rows = ceil(drop) - 1), within 10 rows
function captains_graphic(gws) {
    let n = 10
    let cols = gws.map(g => {
        let list = _.orderBy(G.rows.filter(r => r.papp[g] > APP_THRESHOLD), r => r.con[g], 'desc')
        let out = [], last = null
        for (let p of list) {
            if (out.length >= n) break
            let v = p.con[g]
            if (last !== null) for (let k = Math.ceil(last - v) - 1; k > 0 && out.length < n; k--) out.push(null)
            if (out.length < n) out.push({ p, v })
            last = v
        }
        while (out.length < n) out.push(null)
        return out
    })
    let head = gws.map(g => `<th colspan="2">GW${g}</th>`).join('')
    let body = ''
    for (let i = 0; i < n; i++) {
        body += '<tr>' + cols.map(col => col[i]
            ? player_cells(col[i].p, col[i].v, false, '')
            : '<td class="nm gap"></td><td class="pt gap"></td>').join('') + '</tr>'
    }
    let banner = `<td colspan="6" class="banner"><div class="banner-row">
        <img class="banner-kiwi" src="static/img/kiwi.png" alt="theFPLkiwi logo">
        <span class="banner-text">@theFPLkiwi top captains</span>
        ${fpl_mark('wide')}</div></td>`
    return `<table class="viz captains">${COLGROUP}<thead><tr>${head}</tr></thead><tbody>${body}</tbody>
        <tfoot><tr>${banner}${banner}</tr></tfoot></table>`
}

// ---- team graphics (fpl_model build_league_tables.py -> data/tables_*.json) ----

// the Premier League logo for the team graphics (not Fantasy, user 2026-11-26), flat: 'Premier', the lion, 'League'
// (user: written flat, the lion goes between the words), from the same parts as fpl_mark. The two word images share
// one scale (capitals rows 1-48; 'League' 66 px tall for its 'g', 'Premier' 51), so their heights keep that ratio.
const pl_mark = () => `<div class="pl-mark"><img class="pl-premier" src="static/img/pl_premier.png" alt="Premier">
    <img class="fpl-lion" src="static/img/pl_lion.png" alt="">
    <img class="pl-league" src="static/img/pl_league.png" alt="League"></div>`

// title banner across the top of a team graphic: kiwi, title, FPL logo
const team_banner = (cols, title) => `<tr><td colspan="${cols}" class="team-banner"><div class="team-banner-row">
    <div class="tb-left"><img class="tb-kiwi" src="static/img/kiwi.png" alt="theFPLkiwi logo"><span class="tb-handle">@theFPLkiwi</span></div>
    <span class="tb-title">${esc(title)}</span>
    <div class="tb-right">${pl_mark()}</div></div></td></tr>`

const MINUS = '−'
const fmt = (v, dp, signed) => {
    let s = Math.abs(v).toFixed(dp)
    if (parseFloat(s) === 0) return (0).toFixed(dp)
    return v < 0 ? MINUS + s : (signed ? '+' + s : s)
}

// league table: Pos + Team in the team's colour; numbers grouped as games | goals | npxG | points
// [heading, key, decimals (whole-number table, projected table), signed, group start]
const LEAGUE_COLS = [
    ['P', 'P', 0, 0, false, true], ['W', 'W', 0, 1, false, false], ['D', 'D', 0, 1, false, false], ['L', 'L', 0, 1, false, false],
    ['GF', 'GF', 0, 1, false, true], ['GA', 'GA', 0, 1, false, false], ['GD', 'GD', 0, 1, true, false],
    ['npxG', 'npxG', 1, 1, false, true], ['npxGA', 'npxGA', 1, 1, false, false], ['npxGD', 'npxGD', 1, 1, true, false],
    ['xPts', 'xPts', 1, 1, false, true], ['Pts', 'Pts', 0, 1, false, false],
]

function league_graphic(rows, title, projected) {
    let n = 2 + LEAGUE_COLS.length
    let cols = '<colgroup><col class="c-pos"><col class="c-team">' + '<col class="c-num">'.repeat(LEAGUE_COLS.length) + '</colgroup>'
    let head = '<tr><th>Pos</th><th class="tm">Team</th>' +
        LEAGUE_COLS.map(([h, , , , , g]) => `<th class="${g ? 'grp' : ''}">${h}</th>`).join('') + '</tr>'
    let body = rows.map(r => {
        let fill = `background:${team_fill(r.team)}`
        return `<tr style="--team:${team_fill(r.team)}"><td class="pos" style="${fill}">${r.Pos}</td><td class="tm" style="${fill}">${esc(r.name)}</td>` +
            LEAGUE_COLS.map(([, k, dp0, dp1, signed, g]) =>
                `<td class="num${g ? ' grp' : ''}${k === 'Pts' ? ' pts' : ''}">${fmt(r[k], projected ? dp1 : dp0, signed)}</td>`).join('') + '</tr>'
    }).join('')
    return `<table class="viz league">${cols}<thead>${team_banner(n, title)}${head}</thead><tbody>${body}</tbody></table>`
}

// next GW's games: each side's cells in its team's colour, expected goals meeting at the dash
function games_graphic(games, gw) {
    let cols = '<colgroup><col class="c-num"><col class="c-num"><col class="c-team"><col class="c-g"><col class="c-dash">' +
        '<col class="c-g"><col class="c-team"><col class="c-num"><col class="c-num"></colgroup>'
    let head = '<tr><th>CS%</th><th>npxG</th><th class="tm">Home</th><th></th><th></th><th></th><th class="tm away">Away</th>' +
        '<th>npxG</th><th>CS%</th></tr>'
    let body = games.map(g => {
        let h = `background:${team_fill(g.home)}`, a = `background:${team_fill(g.away)}`
        return `<tr><td class="num" style="${h}">${Math.round(100 * g.home_cs)}%</td>` +
            `<td class="num" style="${h}">${g.home_npxg.toFixed(2)}</td>` +
            `<td class="tm" style="${h}">${esc(g.home_name)}</td>` +
            `<td class="num goals home" style="${h}">${g.home_g.toFixed(2)}</td><td class="dash">-</td>` +
            `<td class="num goals away" style="${a}">${g.away_g.toFixed(2)}</td>` +
            `<td class="tm away" style="${a}">${esc(g.away_name)}</td>` +
            `<td class="num" style="${a}">${g.away_npxg.toFixed(2)}</td>` +
            `<td class="num" style="${a}">${Math.round(100 * g.away_cs)}%</td></tr>`
    }).join('')
    return `<table class="viz games">${cols}<thead>${team_banner(9, `GW${gw} Scores`)}${head}</thead>
        <tbody>${body}</tbody></table>`
}

function team_graphics(T) {
    // no explainer footers (user 2026-11-26: the tables are self-explanatory)
    return [
        league_graphic(T.current, 'Current Standings', false),
        league_graphic(T.projected, 'Projected Standings', true),
        league_graphic(T.clean, 'Team Strengths', true),
        games_graphic(T.fixtures, T.next_gw),
    ]
}

function render_graphics() {
    let g0 = G.gws[0], horizon = G.gws.length
    let html = [
        position_graphic(`GW${g0}`, r => r.con[g0], r => r.papp[g0] > APP_THRESHOLD,
            'Projected pts if they play, >10% threshold', 'next-gw'),
        position_graphic(`GW${g0}-...`, r => r.planning, () => true,
            `Next ${horizon} GWs with a ${PLANNING_DECAY} time decay, +2pts per no-show (as if a sub came on)`, 'planning'),
        captains_graphic(G.gws.slice(0, 6)),
        ...(G.tables ? team_graphics(G.tables) : []),
    ]
    $('#graphics').html(html.map(h => `<div class="viz-scroll">${h}</div>`).join(''))
    fit_name_columns()
    fit_team_columns()
    if (document.fonts) document.fonts.ready.then(() => { fit_name_columns(); fit_team_columns() })   // again once Rockwell / Arvo has loaded
}

// widest name (and heading, less its points column) across all graphics -> one width for every name column
function fit_name_columns() {
    let probe = $('<span class="viz-probe"></span>').appendTo('#graphics')
    let width = (text, bold) => probe.toggleClass('bold', bold).text(text)[0].getBoundingClientRect().width
    let pt = $('table.viz col.c-pt').first().width() || 53
    let names = _.uniq($('table.viz td.nm').map((i, td) => td.textContent).get())
    let heads = _.uniq($('table.viz th').map((i, th) => th.textContent).get())
    let w = Math.max(..._.map(names, n => width(n, false) + 8), ..._.map(heads, h => width(h, true) + 8 - pt))
    probe.remove()
    $('#graphics').css('--nm-w', Math.ceil(w) + 'px')
}

// team graphics: one team-column width for all of them = the widest team name or Team / Home / Away heading,
// plus the cell padding (3 + 6 px) and a little air
function fit_team_columns() {
    let probe = $('<span class="viz-probe team"></span>').appendTo('#graphics')
    let width = (text, bold) => probe.toggleClass('bold', bold).text(text)[0].getBoundingClientRect().width
    let names = _.uniq($('table.viz td.tm').map((i, td) => td.textContent).get())
    let heads = _.uniq($('table.viz th.tm').map((i, th) => th.textContent).get())
    let w = names.length ? Math.max(..._.map(names, n => width(n, false)), ..._.map(heads, h => width(h, true))) + 13 : 0
    probe.remove()
    if (w) $('#graphics').css('--tm-w', Math.ceil(w) + 'px')
}

async function load_graphics() {
    let dt = Date.now()
    let latest = await $.getJSON(`data/latest.json?dt=${dt}`)
    let text = await $.ajax({ type: 'GET', url: `data/${latest.file}?dt=${dt}`, dataType: 'text' })
    // league tables + next GW's games: optional, so the player graphics still show without them
    if (latest.tables) G.tables = await $.getJSON(`data/${latest.tables}?dt=${dt}`).catch(e => {
        console.error('No league tables', e); return null })
    let rows = $.csv.toArrays(text.replace(/^﻿/, '').trim())
    let keys = rows[0]
    G.gws = keys.filter(k => /^\d+$/.test(k)).map(k => parseInt(k)).sort((a, b) => a - b)
    G.rows = rows.slice(1).map(a => {
        let o = _.zipObject(keys, a)
        let r = { name: o.name, team: o.team, pos: o.position, planning: parseFloat(o.planning_points) || 0,
                  con: {}, papp: {} }
        G.gws.forEach(g => { r.con[g] = parseFloat(o['ConPts_' + g]) || 0; r.papp[g] = parseFloat(o['P(app)_' + g]) || 0 })
        return r
    })
    render_graphics()
    G.loaded = true
}

// tabs: #graphics shows the graphics, anything else the projections table
function show_tab() {
    let graphics = location.hash === '#graphics'
    $('#tab-table').toggle(!graphics)
    $('#tab-graphics').toggle(graphics)
    $('.kiwi-tabs .nav-link').each((i, a) => $(a).toggleClass('active', $(a).attr('href') === (graphics ? '#graphics' : '#table')))
    if (graphics && !G.loaded) load_graphics().catch(e => {
        console.error('No graphics data', e)
        $('#graphics').text('Could not load the projections.')
    })
    if (!graphics && $.fn.dataTable.isDataTable('#proj_table')) $('#proj_table').DataTable().columns.adjust()
}

$(window).on('hashchange', show_tab)
$(document).ready(show_tab)
