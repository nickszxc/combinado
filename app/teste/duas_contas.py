"""Usa o app de verdade com duas pessoas ao mesmo tempo, cada uma num "celular".
   Antes: npm run web:montar  e  (em ../servidor) node test/ligar.mjs 8800
   Depois: python3 teste/duas_contas.py [pasta-para-prints]"""
import sys, time, re, pathlib, traceback
from playwright.sync_api import sync_playwright, expect
B = "http://127.0.0.1:8800"; P = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "/tmp/prints"); P.mkdir(exist_ok=True, parents=True)
expect.set_options(timeout=9000)
erros, feitos, falhas = [], [], []
class Pessoa:
    def __init__(s, n, nome, uid, **k):
        s.nome, s.uid = nome, uid
        s.c = n.new_context(**{**dict(viewport={"width": 390, "height": 844}, locale="pt-BR", timezone_id="America/Sao_Paulo", has_touch=True, is_mobile=True), **k}); s.g = s.c.new_page(); s.g.set_default_timeout(7000)
        s.g.on("pageerror", lambda e: erros.append(f"{uid}: {str(e)[:300]}")); s.g.on("console", lambda m: erros.append(f"{uid} {m.type}: {m.text[:300]}") if m.type == "error" and "ERR_INTERNET" not in m.text and "WebSocket" not in m.text and "Failed to load resource" not in m.text else None)
    def b(s, nome, exato=True): return s.g.get_by_role("button", name=nome, exact=exato).locator("visible=true").last
    def toca(s, nome, exato=True): s.b(nome, exato).click(); s.g.wait_for_timeout(330)
    def aba(s, nome): s.g.get_by_role("tab", name=nome).first.click(); s.g.wait_for_timeout(450)
    def ve(s, txt, exato=False): expect(s.g.get_by_text(txt, exact=exato).locator("visible=true").first).to_be_visible()
    def nao_ve(s, txt): expect(s.g.get_by_text(txt).locator("visible=true")).to_have_count(0)
    def escreve(s, rot, v): s.g.get_by_label(rot, exact=True).locator("visible=true").last.fill(v)
    def foto(s, n): s.g.wait_for_timeout(450); s.g.screenshot(path=str(P / f"{n}.png"))
    def vai(s, u): s.g.goto(B + u); s.g.wait_for_timeout(1300)
    def segura(s, loc):  # segurar o dedo (com o mouse) sem mover
        q = loc.bounding_box(); m = s.g.mouse; m.move(q["x"] + q["width"] / 2, q["y"] + q["height"] / 2); m.down(); s.g.wait_for_timeout(480); m.up(); s.g.wait_for_timeout(400)
    def arrasta(s, de, para, dy=0.5):
        a, m = de.bounding_box(), s.g.mouse; m.move(a["x"] + a["width"] / 2, a["y"] + a["height"] / 2); m.down(); s.g.wait_for_timeout(420); m.move(a["x"] + a["width"] / 2 + 14, a["y"] + a["height"] / 2 + 14); s.g.wait_for_timeout(120)
        q = para.bounding_box(); x, y = q["x"] + q["width"] / 2, q["y"] + q["height"] * dy
        m.move(x, y, steps=8); s.g.wait_for_timeout(200); m.move(x + 1, y); s.g.wait_for_timeout(120); m.up(); s.g.wait_for_timeout(500)
    def cadastra(s):
        s.g.goto(B); s.toca("Criar conta"); s.escreve("Seu nome", s.nome); s.escreve("Identificador", s.uid); s.escreve("E-mail", s.uid + "@teste.com"); s.escreve("Senha", "senha-forte-1"); s.toca("Criar conta"); s.ve("Guarde este código"); s.toca("Já guardei"); s.ve(s.nome.split()[0])
def passo(nome):
    def d(f):
        try: f(); feitos.append(nome); print("ok   ", nome, flush=True)
        except Exception as e:
            falhas.append(nome); print("FALHA", nome, "\n   ", "\n    ".join(str(e).splitlines()[:9]), flush=True)
            for x in (ana, bia): 
                try: x.g.screenshot(path=str(P / f"falha-{len(falhas)}-{x.uid}.png"))
                except Exception: pass
        return f
    return d
pw = sync_playwright().start(); n = pw.chromium.launch(args=["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"]); ana, bia = Pessoa(n, "Ana Souza", "ana"), Pessoa(n, "Bia Lima", "bia")

@passo("criar as duas contas")
def _(): ana.cadastra(); bia.cadastra()
@passo("erro de login em português")
def _():
    x = Pessoa(n, "x", "x"); x.g.goto(B); x.escreve("E-mail ou identificador", "ana"); x.escreve("Senha", "errada"); x.toca("Entrar"); x.ve("E-mail ou senha não conferem."); x.c.close()
@passo("criar grupo e entrar por código")
def _():
    ana.ve("Vamos começar?"); ana.foto("boas-vindas"); ana.toca("Criar um grupo"); ana.foto("novo-grupo"); ana.escreve("Nome do grupo", "Família"); ana.toca("Mudar cor e ícone"); ana.toca("Goiaba"); ana.toca("Criar grupo"); ana.ve("Código do grupo"); ana.g.wait_for_timeout(700); ana.foto("convite")
    global cod; cod = ana.g.get_by_text(re.compile(r"^[A-Z0-9]{8}$")).last.inner_text(); ana.toca("Fechar"); bia.vai("/convite/" + cod); bia.ve("Família"); bia.foto("convite-recebido"); bia.toca("Entrar no grupo"); bia.ve("Você entrou em Família."); bia.ve("Visão geral")
    global G; G = re.search(r"/e/([^/?]+)", bia.g.url).group(1)
@passo("tarefa criada por uma aparece na hora para a outra")
def _():
    ana.toca("Nova tarefa em Família"); ana.escreve("O que precisa ser feito?", "Lavar a louça"); ana.toca("Outro dia"); ana.toca("Hoje"); ana.toca("Com horário"); ana.g.get_by_label("Hora", exact=True).fill("23"); ana.g.get_by_label("Minutos", exact=True).fill("50"); ana.foto("prazo"); ana.toca("Definir prazo"); ana.toca("Bia Lima"); ana.foto("nova-simples"); ana.toca("Mais opções"); ana.toca("Alta"); ana.foto("nova-tarefa"); ana.toca("Criar tarefa")
    bia.ve("Lavar a louça"); bia.g.get_by_role("tab", name="Tarefas").last.click(); bia.ve("Lavar a louça"); bia.foto("grupo-tarefas")
@passo("concluir aparece para quem pediu, com aviso e pontos")
def _():
    bia.g.get_by_role("checkbox", name="Concluir Lavar a louça").locator("visible=true").first.click(); ana.ve("Bia Lima concluiu uma tarefa"); ana.vai("/e/" + G); ana.ve("Placar da semana"); ana.ve("20 pts"); ana.foto("grupo-visao")
@passo("tarefa livre com pontos escolhidos: uma cria, a outra pega e ganha")
def _():
    ana.toca("Nova tarefa em Família"); ana.escreve("O que precisa ser feito?", "Limpar a geladeira"); ana.toca("Mais opções"); ana.toca("Pontos da tarefa"); ana.foto("pontos"); ana.toca("50 pontos"); ana.foto("nova-livre"); ana.toca("Criar tarefa")
    bia.vai("/"); bia.ve("Livres para pegar"); bia.foto("inicio-livres"); bia.toca("Pegar Limpar a geladeira"); bia.ve("Combinado, essa é sua."); ana.ve("Bia Lima pegou uma tarefa"); ana.vai("/e/" + G); ana.nao_ve("Livres para pegar")
    bia.g.get_by_role("checkbox", name="Concluir Limpar a geladeira").locator("visible=true").first.click(); ana.ve("70 pts"); ana.foto("placar-novo")
@passo("rodízio todo sábado passa a vez")
def _():
    ana.toca("Nova tarefa em Família"); ana.escreve("O que precisa ser feito?", "Lavar o banheiro"); ana.toca("Outro dia"); ana.toca("Sábado"); ana.toca("Definir prazo"); ana.toca("Mais opções"); ana.toca("Repetir"); ana.foto("repetir"); ana.toca("Repetir assim"); ana.toca("Revezar entre pessoas"); ana.toca("Ana Souza (você)"); ana.toca("Bia Lima"); ana.foto("rodizio"); ana.toca("Pronto"); ana.toca("Criar tarefa")
    bia.vai("/e/" + G); bia.ve("De quem é a vez"); bia.foto("de-quem-e-a-vez"); ana.vai("/e/" + G); ana.b("Lavar o banheiro").click(); ana.ve("Toda semana: sáb"); ana.ve("com Bia"); ana.foto("tarefa-rodizio"); ana.toca("Concluir tarefa")
    bia.ve("Agora é a sua vez")
@passo("detalhe: checklist, etiqueta, comentário com citação, histórico")
def _():
    global T; ana.toca("Voltar"); ana.toca("Nova tarefa em Família"); ana.escreve("O que precisa ser feito?", "Compras do mês"); ana.toca("Criar tarefa"); ana.vai("/e/" + G); ana.g.get_by_role("tab", name="Tarefas").last.click(); ana.toca("Compras do mês"); T = ana.g.url.split("/")[-1]
    for x in ("Arroz", "Feijão", "Café"): ana.escreve("Novo item do checklist", x); ana.g.keyboard.press("Enter")
    bia.vai(f"/e/{G}/t/{T}"); bia.ve("Feijão"); bia.toca("Marcar Arroz"); ana.ve("33%"); expect(ana.b("Desmarcar Arroz")).to_be_visible()
    ana.escreve("Comentário", "@bi"); ana.toca("Bia Lima"); ana.g.get_by_label("Comentário", exact=True).press_sequentially("pega o café bom"); ana.toca("Enviar comentário"); bia.ve("pega o café bom"); bia.vai("/avisos"); bia.ve("Ana Souza citou você"); bia.foto("avisos"); bia.toca("Ana Souza citou você em “Compras do mês”"); bia.ve("Passos"); bia.foto("tarefa")
@passo("sem internet: edita, guarda na fila e envia ao voltar; conflito avisa")
def _():
    bia.c.set_offline(True); bia.g.wait_for_timeout(300)
    t = bia.g.get_by_label("Título da tarefa"); t.fill("Compras da Bia"); t.blur(); bia.toca("Marcar Feijão")
    a = ana.g.get_by_label("Título da tarefa"); a.fill("Compras da Ana"); a.blur(); ana.toca("Marcar Café"); ana.g.wait_for_timeout(700)
    expect(bia.b("Desmarcar Feijão")).to_be_visible(); bia.c.set_offline(False); bia.ve("Outra pessoa mudou a mesma informação")
    expect(ana.g.get_by_label("Título da tarefa")).to_have_value("Compras da Bia"); ana.ve("100%"); expect(bia.b("Desmarcar Café")).to_be_visible(); ana.toca("Mais opções"); ana.foto("tarefa-mais"); ana.g.get_by_text("Ver tudo").last.click(); ana.ve("Compras da Ana para Compras da Bia")
@passo("abrir o app sem internet mostra os dados salvos")
def _():
    bia.vai("/"); bia.g.wait_for_timeout(1500); bia.c.set_offline(True); bia.g.reload(); bia.ve("Bia"); bia.ve("Sem conexão"); bia.ve("Família"); bia.foto("offline")
    bia.toca("Nova tarefa"); bia.escreve("O que precisa ser feito?", "Criada offline"); bia.toca("Criar tarefa"); bia.ve("1 mudança será enviada"); bia.c.set_offline(False); bia.g.wait_for_timeout(500); expect(bia.g.get_by_text("Sem conexão")).to_have_count(0, timeout=40000); bia.g.reload(); bia.aba("Tarefas"); bia.ve("Criada offline")
@passo("conversa: mensagem, digitando, resposta, reação, lida, tarefa a partir de mensagem")
def _():
    ana.vai(f"/e/{G}/c/geral"); bia.vai(f"/e/{G}/c/geral"); ana.g.get_by_label("Mensagem", exact=True).press_sequentially("Quem faz o jantar hoje?", delay=15); bia.ve("digitando"); ana.toca("Enviar"); bia.ve("Quem faz o jantar hoje?")
    m = bia.g.get_by_label("Ana Souza: Quem faz o jantar hoje?"); bia.segura(m); bia.toca("Reagir"); bia.foto("reagir"); bia.toca("🔥"); ana.ve("🔥")
    bia.segura(m); bia.toca("Responder"); bia.escreve("Mensagem", "Eu faço! @ana compra o queijo?"); bia.toca("Enviar"); ana.ve("Eu faço!"); r = ana.g.get_by_label(re.compile("Bia Lima: Eu faço")); ana.segura(r); ana.toca("Transformar em tarefa"); expect(ana.g.get_by_label("O que precisa ser feito?").last).to_have_value(re.compile("Eu faço")); ana.toca("Criar tarefa"); ana.segura(ana.g.get_by_label("Ana Souza: Quem faz o jantar hoje?")); ana.toca("Quem leu"); ana.ve("Bia Lima"); ana.toca("Fechar"); ana.foto("conversa"); bia.foto("conversa-bia")
@passo("editar, fixar e apagar mensagem")
def _():
    m = ana.g.get_by_label("Ana Souza: Quem faz o jantar hoje?"); ana.segura(m); ana.toca("Editar"); ana.escreve("Mensagem", "Quem faz o almoço hoje?"); ana.toca("Salvar edição"); bia.ve("Quem faz o almoço hoje?"); bia.ve("editada"); ana.segura(ana.g.get_by_label("Ana Souza: Quem faz o almoço hoje?")); ana.toca("Fixar"); expect(bia.b("Ver mensagens fixadas")).to_be_visible(); bia.segura(bia.g.get_by_label(re.compile("Bia Lima: Eu faço"))); bia.toca("Apagar para todos"); bia.toca("Apagar"); ana.ve("Mensagem apagada")
@passo("enviar foto e arquivo na conversa")
def _():
    for nome, arq in (("Foto ou vídeo", "assets/icon.png"), ("Arquivo", "app.json")):
        ana.toca("Anexar")
        with ana.g.expect_file_chooser() as f: ana.toca(nome)
        f.value.set_files(arq); ana.g.wait_for_timeout(1500)
    bia.ve("app.json"); i = bia.g.locator('img[src*="/api/arquivos/"]').first; expect(i).to_be_visible(); assert i.evaluate("e=>e.complete&&e.naturalWidth>0"); bia.foto("conversa-foto")
@passo("gravar áudio e a outra pessoa ouvir")
def _():
    ana.c.grant_permissions(["microphone"], origin=B); ana.toca("Gravar áudio"); ana.ve("Gravando"); ana.g.wait_for_timeout(2300); ana.toca("Enviar áudio"); bia.toca("Tocar áudio"); expect(bia.b("Pausar áudio")).to_be_visible(); bia.foto("audio")
@passo("foto de perfil muda para todos")
def _():
    bia.vai("/configuracoes/conta")
    with bia.g.expect_file_chooser() as f: bia.toca("Colocar foto")
    f.value.set_files("assets/icon.png"); bia.ve("Foto atualizada."); expect(ana.g.locator('img[src*="/api/fotos/"]').first).to_be_attached(); bia.vai(f"/e/{G}/c/geral")
@passo("contador de não lidas e conversa privada")
def _():
    ana.vai("/conversas"); bia.escreve("Mensagem", "Chegou o pão"); bia.toca("Enviar"); ana.ve("Bia: Chegou o pão"); ana.foto("conversas"); ana.b("Família", False).click(); ana.g.wait_for_timeout(900); ana.vai("/conversas"); ana.b("Nova conversa").click(); ana.g.get_by_placeholder("Identificador, ex.: @maria").fill("@bia"); ana.toca("Abrir conversa"); ana.ve("Só vocês dois veem"); ana.escreve("Mensagem", "Surpresa pro papai?"); ana.toca("Enviar"); bia.vai("/conversas"); bia.ve("Surpresa pro papai?")
@passo("pastas: criar, subpasta, arrastar tarefa para dentro, progresso")
def _():
    ana.vai("/e/" + G); ana.g.get_by_role("tab", name="Pastas").click(); ana.toca("Nova pasta"); ana.g.get_by_placeholder("Ex.: Cozinha").fill("Casa"); ana.toca("Criar pasta"); ana.toca("Opções de Casa"); ana.toca("Nova subpasta"); ana.g.get_by_placeholder("Ex.: Cozinha").fill("Banheiro"); ana.toca("Criar pasta"); ana.ve("Banheiro", True)
    ana.arrasta(ana.b("Lavar o banheiro"), ana.b("Pasta Banheiro")); ana.ve("Guardada em Banheiro."); ana.ve("0/1"); ana.foto("pastas"); bia.vai("/e/" + G); bia.g.get_by_role("tab", name="Pastas").click(); bia.ve("0/1")
@passo("pasta restrita some para quem não pode ver")
def _():
    ana.toca("Opções de Casa"); ana.toca("Quem pode ver"); ana.toca("Moderadores e administradores"); ana.foto("acesso"); ana.toca("Fechar"); expect(bia.g.get_by_text("Banheiro", exact=True).locator("visible=true")).to_have_count(0); ana.toca("Opções de Casa"); ana.toca("Quem pode ver"); ana.toca("Todo o grupo"); ana.toca("Fechar"); bia.ve("Banheiro", True)
@passo("quadro Kanban: arrastar muda o status para todos")
def _():
    ana.g.get_by_role("tab", name="Tarefas").last.click(); ana.g.wait_for_timeout(500); ana.toca("Mudar visualização"); ana.toca("Quadro Kanban"); ana.g.wait_for_timeout(400); ana.foto("quadro"); c = ana.b("Compras da Bia"); q = c.bounding_box(); m = ana.g.mouse; m.move(q["x"] + 120, q["y"] + 30); m.down(); ana.g.wait_for_timeout(420); m.move(q["x"] + 150, q["y"] + 40, steps=3); m.move(372, q["y"] + 60, steps=6); ana.g.wait_for_timeout(260); m.move(300, q["y"] + 60, steps=4); ana.g.wait_for_timeout(250); ana.foto("quadro-arrastando"); m.up(); ana.g.wait_for_timeout(600)
    bia.vai(f"/e/{G}/t/{T}"); bia.ve("Em andamento")
@passo("calendário: arrastar reagenda")
def _():
    ana.vai("/calendario"); ana.foto("calendario-mes"); ana.toca("Semana"); ana.foto("calendario-semana"); ana.toca("Dia", True); ana.foto("calendario-dia"); ana.toca("Mês"); hoje = time.localtime(); alvo = ana.g.get_by_role("button", name=re.compile(r"^15 de ")).first
    ana.toca("Criar tarefa neste dia"); ana.escreve("O que precisa ser feito?", "Reagendar isto"); ana.toca("Criar tarefa"); ana.arrasta(ana.b("Reagendar isto"), alvo); ana.ve("Novo prazo: 15"); alvo.click(); ana.ve("Reagendar isto")
@passo("foto obrigatória e aprovação")
def _():
    bia.vai("/e/" + G); ana.vai("/e/" + G); ana.toca("Nova tarefa em Família"); ana.escreve("O que precisa ser feito?", "Arrumar o quarto"); ana.toca("Bia Lima"); ana.toca("Criar tarefa"); ana.g.get_by_role("tab", name="Tarefas").last.click(); ana.toca("Arrumar o quarto"); ana.toca("Mais opções"); ana.g.get_by_role("switch", name="Pedir foto de comprovação").click(); ana.g.get_by_role("switch", name="Pedir aprovação").click(); ana.g.wait_for_timeout(500); u = ana.g.url.replace(B, "")
    bia.vai(u); 
    with bia.g.expect_file_chooser() as f: bia.b("Enviar foto e concluir").click()
    f.value.set_files("assets/icon.png"); bia.ve("Um administrador precisa aprovar"); ana.ve("Bia Lima diz que terminou."); ana.foto("aprovar"); ana.toca("Aprovar"); bia.ve("Concluída"); 
@passo("cargos: promover, e o app da outra pessoa muda junto")
def _():
    ana.vai("/e/" + G); ana.g.get_by_role("tab", name="Participantes").click(); ana.ve("online"); ana.foto("participantes"); ana.toca("Bia Lima"); ana.toca("Mudar cargo"); ana.toca("Moderador"); bia.vai("/e/" + G); bia.g.get_by_role("tab", name="Participantes").click(); expect(bia.b("Convidar pessoas")).to_be_visible()
@passo("pesquisa em tudo, sem ligar para acento")
def _(): ana.vai("/busca"); ana.g.get_by_placeholder("Tarefas, conversas, pastas, arquivos").fill("pao"); ana.ve("Chegou o pão"); ana.g.get_by_placeholder("Tarefas, conversas, pastas, arquivos").fill("banheiro"); ana.ve("Lavar o banheiro"); ana.ve("Pastas"); ana.foto("busca")
@passo("quem não tem conta entra pelo link do convite")
def _():
    x = Pessoa(n, "Caio Reis", "caio"); x.g.goto(B + "/convite/" + cod); x.ve("2 pessoas no grupo"); x.toca("Entrar na conta para aceitar"); x.toca("Criar conta"); x.escreve("Seu nome", x.nome); x.escreve("Identificador", "caio"); x.escreve("E-mail", "caio@teste.com"); x.escreve("Senha", "senha-forte-1"); x.toca("Criar conta"); x.ve("Guarde este código"); x.toca("Já guardei"); x.toca("Entrar no grupo"); x.ve("Você entrou em Família."); x.c.close()
@passo("lixeira: excluir, restaurar")
def _():
    ana.vai(f"/e/{G}/t/{T}"); ana.toca("Opções da tarefa"); ana.foto("menu-tarefa"); ana.toca("Mover para a lixeira"); ana.vai("/lixeira"); ana.toca("Lixeira"); ana.ve("Compras da Bia"); ana.toca("Restaurar Compras da Bia"); ana.ve("A lixeira está vazia"); bia.vai(f"/e/{G}/t/{T}"); expect(bia.g.get_by_label("Título da tarefa")).to_have_value("Compras da Bia")
@passo("etiquetas e filtros")
def _():
    ana.vai(f"/e/{G}/etiquetas"); ana.escreve("Nova etiqueta", "Mercado"); ana.toca("Caju"); ana.toca("Criar etiqueta"); ana.vai(f"/e/{G}/t/{T}"); ana.toca("Mais opções"); ana.toca("Sem etiquetas"); ana.toca("Mercado"); ana.toca("Fechar"); ana.vai("/tarefas"); ana.toca("Todas"); ana.toca("Filtros"); ana.foto("filtros"); ana.toca("Mercado"); ana.toca("Ver 1 tarefa"); ana.ve("Compras da Bia"); ana.nao_ve("Arrumar o quarto")
@passo("backup: exportar e restaurar")
def _():
    ana.vai("/configuracoes/dados")
    with ana.g.expect_download() as d: ana.toca("Baixar tudo")
    d.value.save_as("/tmp/backup.json"); 
    with ana.g.expect_file_chooser() as f: ana.toca("Restaurar de um backup")
    f.value.set_files("/tmp/backup.json"); ana.g.wait_for_timeout(600); ana.toca("Pessoal"); ana.ve("tarefas restauradas"); ana.g.wait_for_timeout(1500); ana.g.reload(); ana.vai("/tarefas"); ana.toca("Todas"); assert ana.g.get_by_text("Compras da Bia").locator("visible=true").count() == 2
@passo("tema: escuro de fábrica, troca para claro e continua depois de recarregar")
def _():
    fundo = lambda: ana.g.evaluate("document.documentElement.style.backgroundColor")
    ana.vai("/perfil"); assert fundo() == "rgb(18, 33, 26)", fundo(); ana.toca("Usar tema claro"); ana.g.wait_for_timeout(1200); assert fundo() == "rgb(239, 244, 241)", fundo(); ana.g.reload(); ana.ve("Metas"); assert fundo() == "rgb(239, 244, 241)", fundo()
@passo("tema escuro, cor e perfil")
def _():
    ana.vai("/perfil"); ana.foto("perfil"); ana.vai("/configuracoes"); ana.foto("config"); ana.vai("/configuracoes/aparencia"); ana.toca("Escuro"); ana.toca("Manga"); ana.foto("aparencia-escura"); ana.vai("/"); ana.foto("inicio-escuro"); ana.vai(f"/e/{G}/c/geral"); ana.foto("conversa-escura"); ana.vai("/configuracoes/avisos"); ana.foto("config-avisos"); bia.vai("/"); bia.foto("inicio")
@passo("as outras telas de ajustes abrem")
def _():
    for r in ("conta", "privacidade", "armazenamento", "inicio"): bia.vai("/configuracoes/" + r); bia.foto("ajustes-" + r)
    bia.vai("/ajuda"); bia.toca("Como faço um rodízio, tipo lavar o banheiro todo sábado?"); bia.ve("a fila anda sozinha"); bia.vai("/sobre"); bia.foto("sobre"); bia.vai(f"/e/{G}/ajustes"); bia.foto("ajustes-grupo")
@passo("modelo de grupo já vem com pastas")
def _():
    ana.vai("/novo-grupo"); ana.toca("República"); ana.toca("Criar grupo"); ana.ve("Código do grupo"); ana.toca("Fechar"); ana.g.get_by_role("tab", name="Pastas").click(); ana.ve("Limpeza"); ana.ve("Contas"); bia.vai(f"/e/{G}/ajustes")
@passo("sair do grupo e do app")
def _():
    bia.toca("Sair do grupo"); bia.toca("Sair do grupo"); bia.ve("Você saiu do grupo."); ana.vai("/e/" + G); ana.ve("Bia saiu do grupo"); bia.vai("/configuracoes"); bia.toca("Sair da conta"); bia.toca("Sair"); bia.ve("E-mail ou identificador")
@passo("excluir a conta")
def _():
    bia.escreve("E-mail ou identificador", "bia"); bia.escreve("Senha", "senha-forte-1"); bia.toca("Entrar"); bia.ve("Bia"); bia.vai("/configuracoes/conta"); bia.toca("Excluir conta"); bia.escreve("Sua senha", "senha-forte-1"); bia.toca("Excluir minha conta"); bia.ve("Sua conta foi excluída."); ana.vai("/conversas"); ana.ve("Conta excluída")
@passo("tablet e computador")
def _():
    x = Pessoa(n, "Ana", "ana", viewport={"width": 1180, "height": 820}, has_touch=False, is_mobile=False); x.g.goto(B); x.escreve("E-mail ou identificador", "ana"); x.escreve("Senha", "senha-forte-1"); x.toca("Entrar"); x.ve("Ana"); x.g.wait_for_timeout(1200); x.foto("tablet-inicio"); x.aba("Calendário"); x.foto("tablet-calendario"); x.aba("Tarefas"); x.toca("Mudar visualização"); x.toca("Quadro Kanban"); x.foto("tablet-quadro"); w = x.g.evaluate("document.documentElement.scrollWidth"); assert w <= 1180, w
print(f"\n{len(feitos)} passos ok, {len(falhas)} falharam: {falhas}"); print("erros no console:", *dict.fromkeys(erros), sep="\n  "); n.close(); pw.stop(); sys.exit(bool(falhas))
