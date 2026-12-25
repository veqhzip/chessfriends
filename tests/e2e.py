#!/usr/bin/env python3
"""Tests de l'appli dans un vrai navigateur, avec des joueurs simulés (mode local, rien n'est envoyé en ligne).
Tout : python3 tests/e2e.py      Un seul : python3 tests/e2e.py secrets      Captures : --shots DOSSIER"""
import functools, http.server, json, os, sys, threading, time, traceback
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SHOTS = sys.argv[sys.argv.index('--shots') + 1] if '--shots' in sys.argv else None
class H(http.server.SimpleHTTPRequestHandler):
    def handle(self):
        try: super().handle()
        except (BrokenPipeError, ConnectionResetError): pass
    def end_headers(self): self.send_header('Cache-Control', 'no-store'); super().end_headers()
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(H, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = f'http://127.0.0.1:{srv.server_port}/?local=1'
ALL = ['marty', 'hugo', 'kylian']; KEY = 'cf_mock_db_v1'

class World:
    """Un téléphone par joueur, une base de données commune."""
    def __init__(s, browser):
        s.ctx = browser.new_context(viewport={'width': 390, 'height': 844}, has_touch=False); s.pages = {}; s.errs = []; s.n = 0
        seed = {}
        for i, u in enumerate(ALL):
            seed[f'users/demo-{u}'] = dict(uid=f'demo-{u}', pseudo=u.capitalize(), photoURL='', avatarColor='#3db4ff', emoji='😎', friendCode=f'AAA-AA{i}', friends=[f'demo-{x}' for x in ALL if x != u], settings={}, openings={}, createdAt=1)
            seed[f'friendCodes/AAA-AA{i}'] = dict(uid=f'demo-{u}')
        p = s.ctx.new_page(); p.goto(BASE + '&none=1'); p.evaluate('([k,v])=>localStorage.setItem(k,v)', [KEY, json.dumps(seed)]); p.close()
    def page(s, u, h='#/'):
        if u not in s.pages:
            p = s.ctx.new_page(); p.on('pageerror', lambda e: s.errs.append(f'{u}: {e}')); p.on('console', lambda m: s.errs.append(f'{u}: {m.text}') if m.type == 'error' else None)
            s.pages[u] = p; p.goto(f'{BASE}&demo={u}{h}')
        else: s.pages[u].evaluate('h=>{location.hash=h}', h)
        s.pages[u].wait_for_timeout(500); return s.pages[u]
    def reload(s, u): s.pages[u].reload(); s.pages[u].wait_for_timeout(900)
    def db(s): return json.loads(next(iter(s.pages.values())).evaluate(f"localStorage.getItem('{KEY}')"))
    def patch(s, path, obj):
        """Modifie un document comme si un autre téléphone l'avait fait."""
        next(iter(s.pages.values())).evaluate("""async([p,o])=>{const {mockBackend:b}=await import('./js/backend/mock.js'); const d=await b.get(p); if(d) await b.update(p,o); else await b.set(p,o);}""", [path, obj])
    def shot(s, u, name):
        if SHOTS: os.makedirs(SHOTS, exist_ok=True); s.pages[u].wait_for_timeout(450); s.pages[u].screenshot(path=f'{SHOTS}/{name}.png')
    def game(s, gid): return s.db()['games/' + gid]
    def new(s, mode=None, tc='blitz5', white='marty', black='hugo', **extra):
        """Crée une partie par le vrai code de l'appli, puis l'adversaire l'accepte."""
        A = s.page('marty'); gid = A.evaluate("""async([o,tc,w,m,inc])=>{const g=await import('./js/chess/game.js'); return g.createGame(o,tc,{whiteUid:w,mode:m,inc})}""", [f'demo-{black if white == "marty" else white}', tc, f'demo-{white}', mode, extra.get('inc', 0)])
        opp = black if white == 'marty' else white
        s.page('marty', f'#/game/{gid}'); B = s.page(opp, f'#/game/{gid}'); B.click('#acc'); B.wait_for_timeout(500); return gid
    def mv(s, u, uci, promo=None):
        p = s.pages[u]; p.click(f'[data-sq="{uci[:2]}"]'); p.wait_for_timeout(60); p.click(f'[data-sq="{uci[2:4]}"]')
        if promo: p.click(f'.promo [data-p="{promo}"]')
        p.wait_for_timeout(330)
    def line(s, w, b, ucis):
        for i, u in enumerate(ucis): s.mv(w if i % 2 == 0 else b, u)
    def sq(s, u, q): return s.pages[u].evaluate("q=>{const i=document.querySelector(`#board [data-sq='${q}'] img`);return i?i.src.split('/').pop().slice(0,2):null}", q)

def until(fn, ms=6000, what=''):
    t = time.time()
    while time.time() - t < ms / 1000:
        try:
            v = fn()
            if v: return v
        except Exception: pass
        time.sleep(.1)
    raise AssertionError('pas arrivé à temps : ' + what)
def eq(a, b, m=''): assert a == b, f'{m} : obtenu {a!r}, attendu {b!r}'
TESTS = []
def test(f): TESTS.append(f); return f

@test
def partie_normale(w):
    "Partie jusqu'au mat, coup visible chez l'autre, fin de partie et bilan"
    g = w.new(); w.line('marty', 'hugo', ['f2f3', 'e7e5']); eq(w.sq('marty', 'e5'), 'bP', 'coup reçu'); w.line('marty', 'hugo', ['g2g4', 'd8h4'])
    r = w.game(g); eq(r['result'], {'winner': 'b', 'reason': 'mat'}); eq(len(r['clk']), 4, 'temps enregistrés')
    until(lambda: 'Défaite' in w.pages['marty'].inner_text('.endm'), what='écran de fin'); until(lambda: w.game(g).get('analysis'), 60000, 'analyse')
@test
def prise_en_passant(w):
    "Prise en passant"
    w.new(); w.line('marty', 'hugo', ['e2e4', 'a7a6', 'e4e5', 'd7d5', 'e5d6']); eq(w.sq('hugo', 'd5'), None); eq(w.sq('hugo', 'd6'), 'wP')
@test
def roque_et_promotion(w):
    "Roque et promotion"
    g = w.new(); w.line('marty', 'hugo', ['e2e4', 'a7a5', 'g1f3', 'a5a4', 'f1c4', 'a4a3', 'e1g1', 'a3b2', 'h2h3', 'b2a1']); eq(w.sq('marty', 'f1'), 'wR'); eq(w.sq('marty', 'a1'), 'bQ'); assert 'O-O' in w.game(g)['moves']
@test
def temps_ecoule(w):
    "Défaite au temps, vérifiée sur le serveur"
    g = w.new(); w.mv('marty', 'e2e4'); w.patch('games/' + g, {'clocks.b': 1500, 'turnStart': int(time.time() * 1000)}); eq(w.game(g)['status'], 'active')
    until(lambda: w.game(g)['status'] == 'finished', 8000, 'fin au temps'); eq(w.game(g)['result'], {'winner': 'w', 'reason': 'temps écoulé'})
@test
def temps_ecoule_double_coup(w):
    "Défaite au temps en Double coup"
    g = w.new('marseillais'); w.mv('marty', 'e2e4'); w.mv('hugo', 'e7e5'); w.patch('games/' + g, {'clocks.b': 1200, 'turnStart': int(time.time() * 1000)})
    until(lambda: w.game(g)['status'] == 'finished', 8000); eq(w.game(g)['result']['winner'], 'w')
@test
def increment_et_pause(w):
    "Ajout de temps par coup, pause, deux « prêt » simultanés, compte à rebours de 10 s"
    g = w.new(inc=5000); w.mv('marty', 'e2e4'); assert w.game(g)['clocks']['w'] > 300000
    w.pages['hugo'].click('#b-pause'); w.pages['marty'].wait_for_selector('[data-act=ready]')
    for u in ('marty', 'hugo'): w.pages[u].evaluate("document.querySelector('[data-act=ready]').click()")
    until(lambda: w.game(g)['pause'] is None, what='fin de pause'); eq(w.pages['marty'].query_selector('[data-act=ready]'), None)
    n = int(w.pages['hugo'].inner_text('.countdown')); assert 7 <= n <= 10, n
@test
def annulation(w):
    "Annuler un coup"
    g = w.new(); w.line('marty', 'hugo', ['e2e4', 'e7e5']); w.pages['hugo'].click('#b-undo'); w.pages['marty'].click('[data-ans="undo-y"]'); w.pages['marty'].wait_for_timeout(400)
    eq(w.game(g)['moves'], ['e4']); eq(len(w.game(g)['clk']), 1); eq(w.sq('hugo', 'e7'), 'bP')
@test
def emote_garde_la_selection(w):
    "Une emote ne désélectionne pas la pièce"
    w.new(); w.pages['marty'].click('[data-sq="e2"]'); w.pages['hugo'].click('[data-r="🔥"]'); w.pages['marty'].wait_for_timeout(500); assert w.pages['marty'].query_selector('.sq.sel')
@test
def premove_normal(w):
    "Premove (partie normale et Blitz roulette)"
    for mode in (None, 'roulette'):
        g = w.new(mode); w.mv('marty', 'e2e4'); w.mv('marty', 'g1f3'); eq(len(w.game(g)['moves']), 1); w.mv('hugo', 'e7e5'); until(lambda: w.game(g)['moves'] == ['e4', 'e5', 'Nf3'], what=f'premove {mode}')
@test
def premove_variantes(w):
    "Premove dans les modes Fun : jeu normal, reprise, premove devenu impossible, annulation"
    for mode, a, b, pre in [('atomic', 'e2e4', 'e7e5', 'g1f3'), ('antichess', 'e2e3', 'h7h6', 'g1f3'), ('horde', 'a4a5', 'e7e6', 'h4h5'), ('mystery', 'e2e4', 'e7e5', 'd2d4'), ('racing', 'h2h3', 'a2a3', 'h3h4')]:
        g = w.new(mode); w.mv('marty', a); w.mv('marty', pre); assert w.pages['marty'].query_selector('.sq.pre'), mode; eq(len(w.game(g)['moves']), 1, mode); w.mv('hugo', b)
        until(lambda: len(w.game(g)['moves']) == 3, what='premove ' + mode); eq(w.game(g)['moves'][2][:4], pre)
    g = w.new('atomic'); w.mv('marty', 'e2e4'); w.mv('marty', 'e4d5'); w.mv('hugo', 'a7a6'); w.pages['marty'].wait_for_timeout(500); eq(len(w.game(g)['moves']), 2, 'premove impossible ignoré'); assert not w.pages['marty'].query_selector('.sq.pre')
    w.mv('marty', 'd2d4'); w.mv('marty', 'c2c3'); w.pages['marty'].click('[data-sq="h5"]'); w.mv('hugo', 'h7h6'); w.pages['marty'].wait_for_timeout(500); eq(len(w.game(g)['moves']), 4, 'premove annulé')
    g = w.new('marseillais'); w.mv('marty', 'e2e4'); w.mv('marty', 'd2d4'); w.mv('hugo', 'e7e5'); w.pages['marty'].wait_for_timeout(300); eq(len(w.game(g)['moves']), 2, 'attend le 2e coup'); w.mv('hugo', 'a7a6'); until(lambda: len(w.game(g)['moves']) == 4, what='premove double coup')
def pick(w, u, q): w.pages[u].click(f'[data-sq="{q}"]'); w.pages[u].click('.modal [data-act=y]'); w.pages[u].wait_for_timeout(350)
def lisible_par(w, uid): return {k: v for k, v in w.db().items() if not k.startswith('games/') or uid in v['players']}
@test
def secrets_piece_piegee(w):
    "Pièce piégée : secret illisible par l'adversaire, explosion, révélation à la fin"
    g = w.new('trap'); pick(w, 'marty', 'a2'); eq(w.game(g)['trap'], {'w': '?', 'b': None}); pick(w, 'hugo', 'd7')
    for me, q in (('demo-marty', 'd7'), ('demo-hugo', 'a2')):
        vis = lisible_par(w, me); assert f'"{q}"' not in json.dumps(vis), f'{me} peut lire {q}'
    assert '💣' in w.pages['marty'].inner_text('[data-sq="a2"]') and '💣' not in w.pages['marty'].inner_text('[data-sq="d7"]')
    w.reload('hugo'); assert '💣' in w.pages['hugo'].inner_text('[data-sq="d7"]'), 'secret retrouvé après réouverture'
    w.line('marty', 'hugo', ['e2e4', 'd7d5', 'e4d5']); until(lambda: w.sq('marty', 'd5') is None and w.sq('hugo', 'd5') is None, what='explosion chez les deux')
    assert 'Boum' in w.pages['marty'].inner_text('body'); w.shot('marty', 'piege'); w.mv('hugo', 'g8f6'); w.mv('marty', 'g1f3'); eq(len(w.game(g)['moves']), 5)
    w.pages['hugo'].click('#b-resign'); w.pages['hugo'].click('.modal [data-act=y]'); until(lambda: w.game(g)['trap'] == {'w': 'a2', 'b': 'd7'}, what='révélation'); until(lambda: 'd7 au départ' in w.pages['marty'].inner_text('.endm'), what='affichage')
@test
def secrets_piege_change_le_mat(w):
    "Pièce piégée : un « mat » qui explose n'est pas un mat ; un vrai mat par prise est bien compté"
    for trap, fini in (('f7', False), ('a7', True)):
        g = w.new('trap'); pick(w, 'marty', 'a2'); pick(w, 'hugo', trap); w.line('marty', 'hugo', ['e2e4', 'e7e5', 'd1h5', 'b8c6', 'f1c4', 'g8f6', 'h5f7'])
        if fini: until(lambda: w.game(g)['status'] == 'finished', what='mat'); eq(w.game(g)['result'], {'winner': 'w', 'reason': 'mat'})
        else: until(lambda: w.sq('marty', 'f7') is None, what='explosion'); eq(w.game(g)['status'], 'active'); w.mv('hugo', 'f6e4'); eq(len(w.game(g)['moves']), 8)
@test
def secrets_dame_cachee(w):
    "Dame cachée : secret illisible, révélation, prise annoncée, mat paré par la dame cachée"
    g = w.new('hidden-queen'); pick(w, 'marty', 'e2'); pick(w, 'hugo', 'd7')
    for me, q in (('demo-marty', 'd7'), ('demo-hugo', 'e2')): assert f'"{q}"' not in json.dumps(lisible_par(w, me)), me
    w.line('marty', 'hugo', ['e2e4', 'd7d5', 'e4d5']); until(lambda: "sa dame cachée" in w.pages['marty'].inner_text('body'), what='annonce de la prise')
    g = w.new('hidden-queen'); pick(w, 'marty', 'a2'); pick(w, 'hugo', 'h7'); w.line('marty', 'hugo', ['e2e4', 'e7e5', 'f1c4', 'b8c6', 'd1h5', 'g8f6', 'h5f7']); w.pages['hugo'].wait_for_timeout(600)
    r = w.game(g); eq(r['status'], 'finished', 'mat classique'); eq(r['result']['winner'], 'w')
    g = w.new('hidden-queen'); pick(w, 'marty', 'a2'); pick(w, 'hugo', 'g7'); w.line('marty', 'hugo', ['e2e4', 'e7e5', 'f1c4', 'b8c6', 'd1h5', 'a7a6', 'h5f7']); w.pages['hugo'].wait_for_timeout(600)
    eq(w.game(g)['status'], 'active', 'la dame cachée g7 peut prendre f7'); w.mv('hugo', 'g7f7'); eq(w.sq('marty', 'f7'), 'bQ')
@test
def autres_modes_fun(w):
    "960, 3 échecs, colline, brouillard, atomique, course de rois, Double coup"
    g = w.new('three-check'); w.line('marty', 'hugo', ['e2e4', 'e7e5', 'd1h5', 'b8c6', 'h5f7']); assert '➕' in w.pages['marty'].inner_text('#me')
    g = w.new('koth'); w.line('marty', 'hugo', ['e2e4', 'a7a6', 'e1e2', 'a6a5', 'e2e3', 'a5a4', 'e3d4']); eq(w.game(g)['result']['reason'], 'roi au centre')
    w.new('fog'); assert w.pages['marty'].query_selector_all('.sq.fog'); eq(w.sq('marty', 'e8'), None); w.mv('marty', 'e2e4'); assert 'fog' not in w.pages['marty'].get_attribute('[data-sq="d5"]', 'class')
    g = w.new('chess960'); eq(len(w.pages['marty'].query_selector_all('#board img')), 32)
    g = w.new('atomic'); w.line('marty', 'hugo', ['g1f3', 'f7f6', 'f3e5', 'a7a6', 'e5d7']); eq(w.game(g)['result']['reason'], 'roi explosé')
    g = w.new('racing'); w.line('marty', 'hugo', ['h2h3', 'a2a3', 'h3h4', 'a3a4', 'h4h5', 'a4a5', 'h5h6', 'a5a6', 'h6g7', 'a6a5', 'g7g8']); eq(w.game(g)['result'], {'winner': 'w', 'reason': 'roi arrivé'})
@test
def tournoi(w):
    "Tournoi à 3 : création, matchs, résultats partagés, classement, vainqueur"
    A = w.page('marty'); w.page('hugo'); w.page('kylian'); A.click('#tours'); A.click('#mk'); w.shot('marty', 'tournoi_creation'); A.click('.modal [data-act=go]'); A.wait_for_timeout(500); tid = A.evaluate("location.hash.split('/').pop()")
    for u in ALL: w.page(u, '#/'); w.pages[u].click(f'[data-tour="{tid}"]'); w.pages[u].wait_for_timeout(300); eq(len(w.pages[u].query_selector_all('[data-play]')), 2, f'matchs de {u}')
    w.shot('marty', 'tournoi_debut'); ids = []
    for a, b, win in (('marty', 'hugo', 'marty'), ('marty', 'kylian', 'marty'), ('hugo', 'kylian', 'kylian')):
        w.page(a, f'#/tour/{tid}'); w.page(b, f'#/tour/{tid}'); w.pages[a].evaluate("n=>[...document.querySelectorAll('.tm')].find(e=>e.innerText.includes(n)&&e.querySelector('[data-play]')).querySelector('[data-play]').click()", b.capitalize()); w.pages[a].wait_for_timeout(400)
        gid = w.pages[a].evaluate("location.hash.split('/').pop()"); ids.append(gid); w.pages[b].wait_for_timeout(200); w.pages[b].evaluate("[...document.querySelectorAll('[data-play]')].find(e=>e.innerText==='Rejoindre').click()"); w.pages[b].wait_for_timeout(500); eq(w.game(gid)['status'], 'active')
        lose = b if win == a else a; wh = w.game(gid)['white'][5:]; w.mv(wh, 'e2e4'); w.pages[lose].click('#b-resign'); w.pages[lose].click('.modal [data-act=y]'); w.pages[lose].wait_for_timeout(300)
    eq(len(set(ids)), 3)
    for u in ALL:
        w.page(u, f'#/tour/{tid}'); w.pages[u].evaluate("document.querySelectorAll('.modal').forEach(m=>m.remove())"); t = until(lambda: (lambda x: x if '3/3' in x else None)(w.pages[u].inner_text('#app')), what=f'classement complet chez {u}'); assert 'Marty' in w.pages[u].inner_text('.champ'), u
    eq([r.split('\n')[-1] for r in [e.inner_text() for e in w.pages['hugo'].query_selector_all('.trk:not(.hd)')]], ['2', '1', '0']); w.shot('marty', 'tournoi_fin'); w.page('marty', '#/tours'); assert 'Terminés'.lower() in w.pages['marty'].inner_text('#app').lower()
    w.page('hugo', '#/tours'); w.page('marty', f'#/tour/{tid}'); w.pages['marty'].click('#rm'); w.pages['marty'].click('.modal [data-act=y]'); w.pages['hugo'].wait_for_timeout(500); assert 'Aucun tournoi' in w.pages['hugo'].inner_text('#app')
FAKE = """async([u,o,list])=>{const {analyzeMoves}=await import('./js/chess/analysis.js'); const {mockBackend:b}=await import('./js/backend/mock.js'); let k=0;
 for(const x of list){const a=await analyzeMoves(x.moves); await b.set('games/fake'+(++k),{players:[u,o],white:x.white?u:o,black:x.white?o:u,createdBy:u,names:{},emojis:{},status:'finished',tc:{id:'blitz5',label:'Blitz 5 min',kind:'blitz',base:300000,inc:0},moves:x.moves,fen:'',clocks:{w:1,b:1},clk:x.clk||null,result:x.result,createdAt:Date.now()-k*1e5,finishedAt:Date.now()-k*1e5,analysis:a});}}"""
SCOTCH = 'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5 Nb3 Bb6 Nc3 Nf6 Bg5 h6 Bh4 d6 Qd2 O-O O-O-O Re8'.split()
SCANDI = 'e4 d5 exd5 Qxd5 Nc3 Qa5 b4 Qxb4 Rb1 Qa5 Nf3 Nf6 Bc4 Qh5 O-O Bg4'.split()
LONDON = 'd4 d5 Bf4 Nf6 e3 e6 Nf3 c5 c3 Nc6 Nbd2 Bd6 Qa4 Bxf4 exf4 O-O'.split()
@test
def ouvertures_et_points_faibles(w):
    "Ouvertures reliées aux parties, ajout de la réponse, écran « Mes points faibles »"
    A = w.page('marty'); A.evaluate("location.hash='#/weak'"); A.wait_for_timeout(400); assert '0/3' in A.inner_text('#app')
    A.evaluate(FAKE, ['demo-marty', 'demo-hugo', [dict(moves=SCOTCH, white=True, result=dict(winner='b', reason='temps écoulé')), dict(moves=SCANDI, white=False, result=dict(winner='b', reason='abandon')), dict(moves=LONDON, white=True, result=dict(winner='b', reason='temps écoulé'))]])
    w.page('marty', '#/openings'); t = A.inner_text('.vgroup'); assert 'écossaise' in t and '5.Cb3' in t and 'Fe3' in t, t; w.shot('marty', 'ouvertures')
    A.click('[data-t="b"]'); t = A.inner_text('.vgroup'); assert 'scandinave' in t and 'Hugo est sorti' in t and '4.b4' in t, t
    A.click('[data-see]'); A.wait_for_timeout(500); assert A.query_selector('#theo-rev') and A.query_selector('#theo-add'); A.eval_on_selector('#theo', 'e=>e.scrollIntoView()'); w.shot('marty', 'theorie'); A.click('#theo-add'); A.wait_for_timeout(500)
    line = w.db()['users/demo-marty']['customLines']['scandinave'][0]['line']; assert line.startswith('e4 d5 exd5 Qxd5 Nc3 Qa5 b4 '), line; assert 'Dans tes parties'.lower() in A.inner_text('#app').lower() and 'Contre 4.b4' in A.inner_text('#app'); w.shot('marty', 'ouverture_detail')
    A.click('.vrow[data-v^="c-"]'); A.wait_for_timeout(800); assert 'scandinave' in A.inner_text('#app')
    w.page('marty', '#/stats'); A.click('#weak'); A.wait_for_timeout(700); t = A.inner_text('#app'); assert 'point faible' in t and 'manques de temps' in t and '2 défaites au temps' in t.replace('\n', ' '), t; w.shot('marty', 'points_faibles')
    tot = sum(A.evaluate("[...document.querySelectorAll('.wp')].map(e=>parseInt(e.innerText)||0)")); assert 98 <= tot <= 102, tot
@test
def ouvertures_entrainement(w):
    "Entraînement : bon coup, erreur, indice, ligne perso"
    A = w.page('marty', '#/train/italienne/ita-giuoco'); w.mv('marty', 'e2e4'); A.wait_for_timeout(1300); eq(w.sq('marty', 'e5'), 'bP', 'réponse du bot'); w.mv('marty', 'g1f3'); A.wait_for_timeout(1300); eq(w.sq('marty', 'c6'), 'bN')
    w.page('marty', '#/opening/scandinave'); assert len(A.query_selector_all('.vrow')) >= 8; w.page('marty', '#/opening/italienne/new'); A.wait_for_selector('#save')
@test
def ordi(w):
    "Partie contre l'ordi"
    A = w.page('marty'); A.evaluate("import('./js/screens/bot.js').then(b=>b.startBotGame({level:2,color:'w'}))"); A.wait_for_timeout(700); w.mv('marty', 'e2e4'); until(lambda: len(A.query_selector_all('.mvw')) == 2, 15000, "réponse de l'ordi")
@test
def exercices(w):
    "Exercices tirés des erreurs"
    A = w.page('marty'); A.evaluate(FAKE, ['demo-marty', 'demo-hugo', [dict(moves='e4 e5 Qh5 Nc6 Bc4 g6 Qf3 Nf6 g4 Nd4 Qxf6 Qxf6'.split(), white=True, result=dict(winner='b', reason='abandon'))]]); w.page('marty', '#/stats'); assert A.query_selector('#puz .nbadge'), 'pastille'; w.page('marty', '#/puzzles'); A.wait_for_timeout(300); assert 'Aucune erreur' not in A.inner_text('#app')
@test
def tous_les_ecrans(w):
    "Chaque écran s'ouvre sans erreur et sans déborder"
    A = w.page('marty')
    for h in ['#/', '#/openings', '#/games', '#/stats', '#/settings', '#/puzzles', '#/weak', '#/tours', '#/bot', '#/duel/demo-hugo', '#/brilliants', '#/tour/inconnu']:
        w.page('marty', h); assert len(A.inner_text('#app')) > 10, h; ov = A.evaluate('document.documentElement.scrollWidth-innerWidth'); assert ov <= 0, f'{h} déborde de {ov}px'
    w.page('marty', '#/'); w.shot('marty', 'accueil')
@test
def partie_ancien_format(w):
    "Partie Fun commencée avec l'ancienne version (secrets en clair) : toujours jouable"
    g = w.new('trap'); w.patch('games/' + g, {'trap.w': 'a2', 'trap.b': 'd7', 'turnStart': int(time.time() * 1000)}); w.pages['marty'].wait_for_timeout(300); w.line('marty', 'hugo', ['e2e4', 'd7d5', 'e4d5']); until(lambda: w.sq('marty', 'd5') is None, what='explosion')

names = [a for a in sys.argv[1:] if not a.startswith('--') and a != SHOTS]
bad = 0; t0 = time.time()
with sync_playwright() as p:
    exe = '/usr/bin/google-chrome'; b = p.chromium.launch(executable_path=exe) if os.path.exists(exe) else p.chromium.launch()
    for f in TESTS:
        if names and not any(n in f.__name__ for n in names): continue
        w = World(b); t = time.time()
        try: f(w); assert not w.errs, 'erreurs dans la page : ' + ' | '.join(w.errs[:4]); print(f'  ✓ {f.__doc__} ({time.time() - t:.0f} s)', flush=True)
        except Exception as e:
            bad += 1; print(f'  ✗ {f.__doc__}\n      {type(e).__name__}: {str(e)[:500]}\n      ' + ' <- '.join(str(x.lineno) for x in reversed(traceback.extract_tb(e.__traceback__)) if 'e2e' in x.filename) + (f'\n      page: {w.errs[:3]}' if w.errs else ''), flush=True)
        w.ctx.close()
    b.close()
print(f'{"❌ " + str(bad) + " test(s) en échec" if bad else "✅ Tout passe"} · {time.time() - t0:.0f} s'); sys.exit(1 if bad else 0)
