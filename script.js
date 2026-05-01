var todosMeses = {};
var mesAtual = '';
var editIndex = -1;
var chart = null;
var confirmDeleteIndex = -1;
var confirmDeleteTimeout = null;
var temaAtual = 'dark';

var CATEGORIAS = {
    Fixos: { cor: '#22c55e', icone: 'fas fa-home', classe: 'fixos' },
    Lazer: { cor: '#f59e0b', icone: 'fas fa-gamepad', classe: 'lazer' },
    Investimentos: { cor: '#06b6d4', icone: 'fas fa-chart-line', classe: 'investimentos' }
};

var MESES_NOMES = [
    'Janeiro','Fevereiro','Marco','Abril','Maio','Junho',
    'Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'
];

function getMesKey(a, m) { return a + '-' + String(m).padStart(2, '0'); }
function getHojeKey() { var n = new Date(); return getMesKey(n.getFullYear(), n.getMonth() + 1); }
function parseMesKey(k) { var p = k.split('-'); return { ano: +p[0], mes: +p[1] }; }
function formatarMesLabel(k) { var p = parseMesKey(k); return MESES_NOMES[p.mes - 1] + ' ' + p.ano; }
function anteriorKey(k) { var p = parseMesKey(k); return p.mes === 1 ? getMesKey(p.ano - 1, 12) : getMesKey(p.ano, p.mes - 1); }
function proximoKey(k) { var p = parseMesKey(k); return p.mes === 12 ? getMesKey(p.ano + 1, 1) : getMesKey(p.ano, p.mes + 1); }
function getDadosMes(k) { if (!todosMeses[k]) todosMeses[k] = { salario: 0, gastos: [] }; return todosMeses[k]; }
function isMesAtual(k) { return k === getHojeKey(); }

function alternarTema() {
    var toggle = document.getElementById('themeToggle');
    setTema(toggle.checked ? 'light' : 'dark');
}

function setTema(tema) {
    temaAtual = tema;
    document.body.className = tema;
    var toggle = document.getElementById('themeToggle');
    document.getElementById('themeLabel').textContent = 'Modo claro';
    toggle.checked = tema === 'light';
    try { localStorage.setItem('fincontrol_tema', tema); } catch(e) {}
    if (chart) { chart.destroy(); chart = null; }
    renderGrafico();
}

document.addEventListener('DOMContentLoaded', function() {
    carregarDoStorage();
    mesAtual = getHojeKey();

    var temaSalvo = null;
    try { temaSalvo = localStorage.getItem('fincontrol_tema'); } catch(e) {}
    setTema(temaSalvo === 'light' ? 'light' : 'dark');

    renderTudo();

    document.getElementById('sidebarOverlay').addEventListener('click', fecharSidebar);
    document.getElementById('editModal').addEventListener('click', function(e) { if (e.target === this) fecharModal(); });
    document.getElementById('salarioInput').addEventListener('keydown', function(e) { if (e.key === 'Enter') { e.preventDefault(); definirSalario(); } });
    document.addEventListener('keydown', function(e) { if (e.key === 'Escape') { fecharModal(); fecharSidebar(); } });
});

function mesAnterior() { mesAtual = anteriorKey(mesAtual); renderTudo(); }
function mesProximo() { if (isMesAtual(proximoKey(mesAtual))) return; mesAtual = proximoKey(mesAtual); renderTudo(); }
function irParaMesAtual() { mesAtual = getHojeKey(); renderTudo(); }

function renderMesNav() {
    document.getElementById('mesTitulo').textContent = formatarMesLabel(mesAtual);
    document.getElementById('mesBadge').style.display = isMesAtual(mesAtual) ? '' : 'none';
    document.getElementById('btnMesProximo').disabled = isMesAtual(mesAtual);
    var btnHoje = document.getElementById('btnMesAtual');
    if (isMesAtual(mesAtual)) { btnHoje.classList.add('escondido'); } else { btnHoje.classList.remove('escondido'); }
}

function toggleParcelado() {
    var c = document.getElementById('parceladoCheck').checked;
    document.getElementById('parceladoFields').classList.toggle('visible', c);
    document.getElementById('parcelaAjuda').style.display = c ? '' : 'none';
    if (c) document.getElementById('parcelaAtual').value = 1;
    if (!c) { document.getElementById('totalParcelas').value = ''; document.getElementById('parcelaAtual').value = ''; }
}

function toggleEditParcelado() {
    document.getElementById('editParceladoFields').classList.toggle('visible', document.getElementById('editParceladoCheck').checked);
}

function definirSalario() {
    var input = document.getElementById('salarioInput');
    var valor = parseFloat(input.value);
    if (isNaN(valor) || valor <= 0) { mostrarToast('Insira um valor valido.', 'warning'); input.focus(); return; }
    getDadosMes(mesAtual).salario = valor;
    input.value = '';
    salvarNoStorage();
    renderTudo();
    mostrarToast('Salario de ' + formatarMesLabel(mesAtual) + ' definido!', 'success');
    fecharSidebar();
}

function adicionarGasto(e) {
    e.preventDefault();
    var dados = getDadosMes(mesAtual);
    if (dados.salario <= 0) { mostrarToast('Defina o salario deste mes primeiro.', 'warning'); return; }
    var nome = document.getElementById('gastoNome').value.trim();
    var valor = parseFloat(document.getElementById('gastoValor').value);
    var categoria = document.getElementById('gastoCategoria').value;
    var parcelado = document.getElementById('parceladoCheck').checked;
    if (!nome || isNaN(valor) || valor <= 0 || !categoria) { mostrarToast('Preencha todos os campos.', 'warning'); return; }

    if (parcelado) {
        var tP = parseInt(document.getElementById('totalParcelas').value);
        var pA = parseInt(document.getElementById('parcelaAtual').value);
        if (isNaN(tP) || tP < 2) { mostrarToast('Total de parcelas deve ser pelo menos 2.', 'warning'); return; }
        if (isNaN(pA) || pA < 1 || pA > tP) { mostrarToast('Parcela atual deve ser entre 1 e ' + tP + '.', 'warning'); return; }
    }

    // Verificar se já existe gasto com o mesmo nome (ignorando maiúsculas/minúsculas)
    var nomeLower = nome.toLowerCase();
    var existenteIndex = -1;
    for (var i = 0; i < dados.gastos.length; i++) {
        if (dados.gastos[i].nome.toLowerCase() === nomeLower) {
            existenteIndex = i;
            break;
        }
    }

    if (existenteIndex >= 0) {
        // Atualizar gasto existente em vez de criar duplicado
        var existente = dados.gastos[existenteIndex];
        existente.valor += valor;
        existente.categoria = categoria;

        if (parcelado) {
            if (!existente.parcelado) {
                existente.parcelado = true;
                existente.totalParcelas = tP;
                existente.parcelaAtual = pA;
            } else {
                existente.totalParcelas = Math.max(existente.totalParcelas, tP);
                if (existente.parcelaAtual < existente.totalParcelas) {
                    existente.parcelaAtual++;
                }
            }
        } else if (existente.parcelado && existente.parcelaAtual < existente.totalParcelas) {
            existente.parcelaAtual++;
        }

        document.getElementById('gastoForm').reset();
        document.getElementById('parceladoFields').classList.remove('visible');
        document.getElementById('parcelaAjuda').style.display = 'none';
        document.getElementById('gastoNome').focus();
        salvarNoStorage();
        renderTudo();

        var tg = calcularTotalGasto();
        if (tg > dados.salario) {
            mostrarToast('"' + nome + '" atualizado - ' + formatarMoeda(tg - dados.salario) + ' acima do salario!', 'danger');
        } else {
            mostrarToast('"' + nome + '" atualizado para ' + formatarMoeda(existente.valor), 'success');
        }
        return;
    }

    // Criar novo gasto
    var gasto = { nome: nome, valor: valor, categoria: categoria, parcelado: false, totalParcelas: 0, parcelaAtual: 0, id: Date.now() };

    if (parcelado) {
        gasto.parcelado = true;
        gasto.totalParcelas = tP;
        gasto.parcelaAtual = pA;
    }

    dados.gastos.push(gasto);
    document.getElementById('gastoForm').reset();
    document.getElementById('parceladoFields').classList.remove('visible');
    document.getElementById('parcelaAjuda').style.display = 'none';
    document.getElementById('gastoNome').focus();
    salvarNoStorage();
    renderTudo();

    var tg2 = calcularTotalGasto();
    if (tg2 > dados.salario) { mostrarToast('Gastos ultrapassaram o salario em ' + formatarMoeda(tg2 - dados.salario) + '!', 'danger'); }
    else { mostrarToast(gasto.parcelado ? '"' + nome + '" - Parcela ' + gasto.parcelaAtual + '/' + gasto.totalParcelas : '"' + nome + '" adicionado!', 'success'); }
}

function editarGasto(index) {
    var gasto = getDadosMes(mesAtual).gastos[index];
    editIndex = index;
    document.getElementById('editNome').value = gasto.nome;
    document.getElementById('editValor').value = gasto.valor;
    document.getElementById('editCategoria').value = gasto.categoria;
    document.getElementById('editParceladoCheck').checked = gasto.parcelado;
    if (gasto.parcelado) {
        document.getElementById('editParceladoFields').classList.add('visible');
        document.getElementById('editTotalParcelas').value = gasto.totalParcelas;
        document.getElementById('editParcelaAtual').value = gasto.parcelaAtual;
    } else {
        document.getElementById('editParceladoFields').classList.remove('visible');
        document.getElementById('editTotalParcelas').value = '';
        document.getElementById('editParcelaAtual').value = '';
    }
    document.getElementById('editModal').classList.add('open');
}

function salvarEdicao() {
    var dados = getDadosMes(mesAtual);
    if (editIndex < 0 || editIndex >= dados.gastos.length) return;
    var nome = document.getElementById('editNome').value.trim();
    var valor = parseFloat(document.getElementById('editValor').value);
    var categoria = document.getElementById('editCategoria').value;
    var parcelado = document.getElementById('editParceladoCheck').checked;
    if (!nome || isNaN(valor) || valor <= 0 || !categoria) { mostrarToast('Preencha todos os campos.', 'warning'); return; }
    dados.gastos[editIndex].nome = nome;
    dados.gastos[editIndex].valor = valor;
    dados.gastos[editIndex].categoria = categoria;
    if (parcelado) {
        var tP = parseInt(document.getElementById('editTotalParcelas').value);
        var pA = parseInt(document.getElementById('editParcelaAtual').value);
        if (isNaN(tP) || tP < 2) { mostrarToast('Total de parcelas deve ser pelo menos 2.', 'warning'); return; }
        if (isNaN(pA) || pA < 1 || pA > tP) { mostrarToast('Parcela atual deve ser entre 1 e ' + tP + '.', 'warning'); return; }
        dados.gastos[editIndex].parcelado = true;
        dados.gastos[editIndex].totalParcelas = tP;
        dados.gastos[editIndex].parcelaAtual = pA;
    } else {
        dados.gastos[editIndex].parcelado = false;
        dados.gastos[editIndex].totalParcelas = 0;
        dados.gastos[editIndex].parcelaAtual = 0;
    }
    fecharModal();
    salvarNoStorage();
    renderTudo();
    mostrarToast('Gasto atualizado!', 'success');
}

function fecharModal() { document.getElementById('editModal').classList.remove('open'); editIndex = -1; }

function confirmarExclusao(index) {
    cancelarExclusao();
    confirmDeleteIndex = index;
    var el = document.getElementById('confirm-' + index);
    if (el) el.classList.add('visible');
    confirmDeleteTimeout = setTimeout(cancelarExclusao, 3000);
}

function cancelarExclusao() {
    if (confirmDeleteIndex >= 0) { var el = document.getElementById('confirm-' + confirmDeleteIndex); if (el) el.classList.remove('visible'); }
    confirmDeleteIndex = -1;
    if (confirmDeleteTimeout) { clearTimeout(confirmDeleteTimeout); confirmDeleteTimeout = null; }
}

function excluirGasto(index) {
    cancelarExclusao();
    var dados = getDadosMes(mesAtual);
    var item = document.querySelector('.gasto-item[data-index="' + index + '"]');
    var fn = function() { dados.gastos.splice(index, 1); salvarNoStorage(); renderTudo(); mostrarToast('Gasto removido.', 'success'); };
    if (item) { item.classList.add('removing'); setTimeout(fn, 300); } else { fn(); }
}

function avancarParcela(index) {
    var dados = getDadosMes(mesAtual);
    var g = dados.gastos[index];
    if (!g || !g.parcelado || g.parcelaAtual >= g.totalParcelas) { mostrarToast('Parcelas ja concluidas!', 'warning'); return; }
    g.parcelaAtual++;
    salvarNoStorage();
    renderTudo();
    mostrarToast(g.parcelaAtual >= g.totalParcelas ? '"' + g.nome + '" concluido!' : '"' + g.nome + '" parcela ' + g.parcelaAtual + '/' + g.totalParcelas, 'success');
}

function calcularTotalGasto() { return getDadosMes(mesAtual).gastos.reduce(function(s, g) { return s + g.valor; }, 0); }

function calcularCategorias() {
    var r = { Fixos: 0, Lazer: 0, Investimentos: 0 };
    getDadosMes(mesAtual).gastos.forEach(function(g) { if (r.hasOwnProperty(g.categoria)) r[g.categoria] += g.valor; });
    return r;
}

function calcularInvestimentos() {
    return getDadosMes(mesAtual).gastos.reduce(function(s, g) { return s + (g.categoria === 'Investimentos' ? g.valor : 0); }, 0);
}

function calcularGastosReais() {
    return getDadosMes(mesAtual).gastos.reduce(function(s, g) { return s + (g.categoria !== 'Investimentos' ? g.valor : 0); }, 0);
}

function renderTudo() { renderMesNav(); renderSalario(); renderResumo(); renderLista(); renderGrafico(); renderSidebarCategorias(); renderAlerta(); renderNoSalarioPrompt(); }

function renderSalario() {
    var d = getDadosMes(mesAtual);
    var display = document.getElementById('salarioDisplay');
    if (d.salario > 0) { display.classList.add('visible'); document.getElementById('salarioValor').textContent = formatarMoeda(d.salario); }
    else { display.classList.remove('visible'); }
}

function renderResumo() {
    var dados = getDadosMes(mesAtual), sal = dados.salario;
    var tg = calcularTotalGasto();
    var investidos = calcularInvestimentos();
    var gastosReais = calcularGastosReais();
    var resto = sal - gastosReais;

    document.getElementById('rcSalario').textContent = sal > 0 ? formatarMoeda(sal) : 'R$ 0,00';
    document.getElementById('rcGasto').textContent = formatarMoeda(tg);
    document.getElementById('rcGastoSub').textContent = dados.gastos.length + ' gasto' + (dados.gastos.length !== 1 ? 's' : '');

    var re = document.getElementById('rcResto'), rs = document.getElementById('rcRestoSub');
    if (sal > 0) {
        re.textContent = formatarMoeda(Math.abs(resto));
        if (resto < 0) {
            re.className = 'rc-value negative';
            rs.textContent = 'Excedido em ' + formatarMoeda(Math.abs(resto));
            rs.style.color = 'var(--danger)';
        } else {
            re.className = 'rc-value positive';
            var pctUsado = ((gastosReais / sal) * 100).toFixed(1);
            rs.textContent = pctUsado + '% do salario';
            rs.style.color = 'var(--muted)';
            if (investidos > 0) {
                rs.textContent += ' | Investido: ' + formatarMoeda(investidos);
            }
        }
    } else {
        re.textContent = 'R$ 0,00';
        re.className = 'rc-value';
        rs.textContent = '--';
        rs.style.color = 'var(--muted)';
    }

    var se = document.getElementById('rcStatus'), ss = document.getElementById('rcStatusSub');
    if (sal <= 0) {
        se.textContent = '--';
        se.style.color = 'var(--muted)';
        ss.textContent = 'Defina um salario';
    } else if (tg === 0) {
        se.textContent = 'Sem gastos';
        se.style.color = 'var(--primary)';
        ss.textContent = 'Adicione seus gastos';
    } else if (gastosReais > sal) {
        se.textContent = 'Critico';
        se.style.color = 'var(--danger)';
        ss.textContent = 'Gastos reais acima do salario';
    } else if (tg > sal && investidos > 0) {
        se.textContent = 'Saldo baixo';
        se.style.color = 'var(--warning)';
        ss.textContent = 'Investido: ' + formatarMoeda(investidos);
    } else if (gastosReais > sal * 0.8) {
        se.textContent = 'Atencao';
        se.style.color = 'var(--warning)';
        ss.textContent = 'Mais de 80% do salario';
        if (investidos > 0) {
            ss.textContent += ' | Investido: ' + formatarMoeda(investidos);
        }
    } else if (investidos > 0) {
        se.textContent = 'Saudavel';
        se.style.color = 'var(--primary)';
        ss.textContent = 'Investido: ' + formatarMoeda(investidos);
    } else {
        se.textContent = 'Saudavel';
        se.style.color = 'var(--primary)';
        ss.textContent = 'Dentro do planejado';
    }
}

function renderLista() {
    var dados = getDadosMes(mesAtual), container = document.getElementById('listaGastos'), empty = document.getElementById('gastoEmpty');
    document.getElementById('listaCount').textContent = dados.gastos.length + ' item' + (dados.gastos.length !== 1 ? 's' : '');
    if (dados.gastos.length === 0) { container.innerHTML = ''; container.appendChild(empty); empty.style.display = ''; return; }
    empty.style.display = 'none';
    var h = '';
    dados.gastos.forEach(function(g, i) {
        var c = CATEGORIAS[g.categoria] || CATEGORIAS.Fixos, done = g.parcelado && g.parcelaAtual >= g.totalParcelas;
        h += '<div class="gasto-item" data-index="' + i + '">';
        h += '<div class="gasto-cat-dot ' + c.classe + '"><i class="' + c.icone + '"></i></div>';
        h += '<div class="gasto-info"><div class="gasto-nome">' + escapeHtml(g.nome) + '</div><div class="gasto-cat-label"><span>' + g.categoria + '</span>';
        if (g.parcelado) {
            h += done ? '<span class="parcela-badge concluido"><i class="fas fa-check" style="font-size:7px;"></i> Concluido</span>' : '<span class="parcela-badge"><i class="fas fa-layer-group" style="font-size:7px;"></i> ' + g.parcelaAtual + '/' + g.totalParcelas + '</span>';
            var tt = g.valor * g.totalParcelas, pg = g.valor * g.parcelaAtual;
            h += !done ? '<span class="parcela-total-info">Total: ' + formatarMoeda(tt) + ' (faltam ' + formatarMoeda(tt - pg) + ')</span>' : '<span class="parcela-total-info">Total: ' + formatarMoeda(tt) + '</span>';
        }
        h += '</div>';
        if (g.parcelado) { h += '<div class="parcela-progress"><div class="parcela-progress-fill' + (done ? ' concluido' : '') + '" style="width:' + ((g.parcelaAtual / g.totalParcelas) * 100).toFixed(1) + '%;"></div></div>'; }
        h += '</div>';
        h += '<div class="gasto-valor-wrap"><div class="gasto-valor">' + formatarMoeda(g.valor) + '</div>' + (g.parcelado ? '<div class="gasto-valor-sub">/parcela</div>' : '') + '</div>';
        h += '<div class="gasto-actions">';
        if (g.parcelado && !done) h += '<button class="btn-action btn-next-parcela" onclick="avancarParcela(' + i + ')" title="Proxima parcela"><i class="fas fa-forward-step"></i></button>';
        h += '<button class="btn-action btn-edit-action" onclick="editarGasto(' + i + ')" title="Editar"><i class="fas fa-pen"></i></button>';
        h += '<button class="btn-action btn-del-action" onclick="confirmarExclusao(' + i + ')" title="Excluir"><i class="fas fa-trash"></i></button>';
        h += '</div>';
        h += '<div class="gasto-confirm" id="confirm-' + i + '"><span>Excluir?</span><button onclick="excluirGasto(' + i + ')">Sim</button><button onclick="cancelarExclusao()">Nao</button></div>';
        h += '</div>';
    });
    container.innerHTML = h;
    container.appendChild(empty);
}

function renderGrafico() {
    var cats = calcularCategorias(), tg = calcularTotalGasto();
    var ce = document.getElementById('chartEmpty'), cc = document.getElementById('chartContainer'), cl = document.getElementById('chartLegend');
    if (tg === 0) { ce.style.display = ''; cc.style.display = 'none'; cl.style.display = 'none'; if (chart) { chart.destroy(); chart = null; } return; }
    ce.style.display = 'none'; cc.style.display = ''; cl.style.display = '';
    var labels = [], data = [], cores = [];
    Object.keys(CATEGORIAS).forEach(function(c) { if (cats[c] > 0) { labels.push(c); data.push(cats[c]); cores.push(CATEGORIAS[c].cor); } });
    var dados = getDadosMes(mesAtual), salRef = dados.salario;
    var textColor = temaAtual === 'dark' ? '#e5e7eb' : '#14532d';
    var mutedColor = temaAtual === 'dark' ? '#6b7280' : '#6b7280';
    var plugin = {
        id: 'ct', afterDraw: function(ci) {
            var ctx = ci.ctx, w = ci.width, h = ci.height;
            ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.font = '800 15px Plus Jakarta Sans'; ctx.fillStyle = textColor;
            ctx.fillText(formatarMoeda(tg), w / 2, h / 2 - 7);
            ctx.font = '500 10px Plus Jakarta Sans'; ctx.fillStyle = mutedColor;
            ctx.fillText('Total Gasto', w / 2, h / 2 + 10);
            ctx.restore();
        }
    };
    if (chart) { chart.data.labels = labels; chart.data.datasets[0].data = data; chart.data.datasets[0].backgroundColor = cores; chart.update('default'); }
    else {
        var ctx = document.getElementById('gastosChart').getContext('2d');
        chart = new Chart(ctx, {
            type: 'doughnut', data: { labels: labels, datasets: [{ data: data, backgroundColor: cores, borderColor: temaAtual === 'dark' ? '#141414' : '#ffffff', borderWidth: 2, hoverBorderWidth: 0, hoverOffset: 6 }] },
            options: {
                responsive: true, maintainAspectRatio: true, cutout: '65%',
                animation: { animateRotate: true, animateScale: true, duration: 700, easing: 'easeOutQuart' },
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        backgroundColor: temaAtual === 'dark' ? '#1a1a1a' : '#14532d',
                        titleFont: { family: 'Plus Jakarta Sans', size: 12, weight: '700' },
                        bodyFont: { family: 'Plus Jakarta Sans', size: 11, weight: '500' },
                        titleColor: '#fff', bodyColor: '#ccc',
                        padding: 10, cornerRadius: 7, displayColors: true, boxPadding: 3,
                        callbacks: {
                            label: function(c) { return ' ' + formatarMoeda(c.parsed) + ' (' + ((c.parsed / tg) * 100).toFixed(1) + '%)'; },
                            afterLabel: function(c) { return salRef > 0 ? ' ' + ((c.parsed / salRef) * 100).toFixed(1) + '% do salario' : ''; }
                        }
                    }
                }
            },
            plugins: [plugin]
        });
    }
    var lh = '';
    Object.keys(CATEGORIAS).forEach(function(c) {
        if (cats[c] > 0) {
            var pg = ((cats[c] / tg) * 100).toFixed(1), ps = salRef > 0 ? ((cats[c] / salRef) * 100).toFixed(1) : '--';
            lh += '<div class="pct-legend-item"><div class="pct-legend-left"><div class="pct-legend-dot ' + CATEGORIAS[c].classe + '"></div><span class="pct-legend-label">' + c + '</span></div><div class="pct-legend-values"><div class="pct-val">' + pg + '%</div><div class="pct-sub">' + formatarMoeda(cats[c]) + (salRef > 0 ? ' &middot; ' + ps + '% sal.' : '') + '</div></div></div>';
        }
    });
    cl.innerHTML = lh;
}

function renderSidebarCategorias() {
    var cats = calcularCategorias(), tg = calcularTotalGasto();
    [['Fixos','sidebarBarFixos','sidebarPctFixos'],['Lazer','sidebarBarLazer','sidebarPctLazer'],['Investimentos','sidebarBarInvest','sidebarPctInvest']].forEach(function(x) {
        var p = tg > 0 ? ((cats[x[0]] / tg) * 100) : 0;
        document.getElementById(x[1]).style.width = p.toFixed(1) + '%';
        document.getElementById(x[2]).textContent = p.toFixed(1) + '%';
    });
}

function renderAlerta() {
    var dados = getDadosMes(mesAtual), a = document.getElementById('alertaSalario');
    var gastosReais = calcularGastosReais();
    if (dados.salario > 0 && gastosReais > dados.salario) {
        document.getElementById('alertaSalarioMsg').textContent = 'Voce esta ' + formatarMoeda(gastosReais - dados.salario) + ' acima do limite (sem contar investimentos).';
        a.classList.add('visible');
    } else { a.classList.remove('visible'); }
}

function renderNoSalarioPrompt() {
    var p = document.getElementById('noSalarioPrompt');
    if (getDadosMes(mesAtual).salario <= 0) p.classList.add('visible'); else p.classList.remove('visible');
}

function toggleSidebar() { document.getElementById('sidebar').classList.toggle('open'); document.getElementById('sidebarOverlay').classList.toggle('open'); }
function fecharSidebar() { document.getElementById('sidebar').classList.remove('open'); document.getElementById('sidebarOverlay').classList.remove('open'); }

function mostrarToast(msg, tipo) {
    var c = document.getElementById('toastContainer'), t = document.createElement('div');
    t.className = 'toast toast-' + (tipo || 'success');
    var ic = tipo === 'danger' ? 'fas fa-circle-exclamation' : tipo === 'warning' ? 'fas fa-triangle-exclamation' : 'fas fa-check-circle';
    t.innerHTML = '<i class="' + ic + '"></i><span>' + msg + '</span>';
    c.appendChild(t);
    setTimeout(function() { t.classList.add('removing'); setTimeout(function() { if (t.parentNode) t.parentNode.removeChild(t); }, 300); }, 3200);
}

function salvarNoStorage() { try { localStorage.setItem('fincontrol_meses', JSON.stringify(todosMeses)); } catch(e) {} }

function carregarDoStorage() {
    try {
        var d = localStorage.getItem('fincontrol_meses');
        if (d !== null) todosMeses = JSON.parse(d);
        Object.keys(todosMeses).forEach(function(k) {
            if (todosMeses[k].gastos) todosMeses[k].gastos.forEach(function(g) {
                if (g.parcelado === undefined) g.parcelado = false;
                if (g.totalParcelas === undefined) g.totalParcelas = 0;
                if (g.parcelaAtual === undefined) g.parcelaAtual = 0;
            });
        });
        var sa = localStorage.getItem('fincontrol_salario'), ga = localStorage.getItem('fincontrol_gastos');
        if ((sa !== null || ga !== null) && Object.keys(todosMeses).length === 0) {
            var hk = getHojeKey(), sv = sa ? JSON.parse(sa) : 0, gv = ga ? JSON.parse(ga) : [];
            gv.forEach(function(g) { if (g.parcelado === undefined) g.parcelado = false; if (g.totalParcelas === undefined) g.totalParcelas = 0; if (g.parcelaAtual === undefined) g.parcelaAtual = 0; });
            todosMeses[hk] = { salario: sv, gastos: gv };
            salvarNoStorage();
            try { localStorage.removeItem('fincontrol_salario'); localStorage.removeItem('fincontrol_gastos'); } catch(e) {}
        }
    } catch(e) { todosMeses = {}; }
}

function formatarMoeda(v) { return 'R$ ' + v.toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
function escapeHtml(t) { var d = document.createElement('div'); d.textContent = t; return d.innerHTML; }