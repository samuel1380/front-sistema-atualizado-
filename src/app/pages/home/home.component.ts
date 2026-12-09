import { Component, NgZone, OnDestroy, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { Chart, ChartConfiguration, ChartData, Plugin, ScriptableContext, TooltipModel } from 'chart.js';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { AuthUserService } from 'src/app/serviceStorage/authUser.service';
import { CustomizerSettingsService } from '../externalComponents/customizer-settings/customizer-settings.service';
import { DashboardFinanceiro, obterDashboard } from 'src/services/financeiro.dashboard.service';
import { buscarDre, DreResponse } from 'src/services/financeiro.dre.service';
import { BoletoAtrasado, listarBoletosAtrasados } from 'src/services/boleto-atrasado.service';
import { buscarDashboardStatus } from 'src/services/trabalho.service';

interface MiniStatCard {
  label: string;
  valor: string;
  detalhe: string;
  rota: string;
  destaque?: 'positivo' | 'alerta' | 'neutro';
}

interface SegmentoBarra {
  label: string;
  percentual: number;
  tom: 'claro' | 'medio' | 'forte' | 'destaque';
}

interface ChartTooltipItem {
  label: string;
  valor: string;
  cor: string;
}

interface ChartTooltipState {
  visivel: boolean;
  titulo: string;
  x: number;
  y: number;
  lado: 'right' | 'left';
  itens: ChartTooltipItem[];
}

const MESES_CURTOS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const MESES_LONGOS = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
];

@Component({
  selector: 'app-home',
  templateUrl: './home.component.html',
  styleUrls: ['./home.component.scss']
})
export class HomeComponent implements OnInit, OnDestroy {
  isAdmin = false;
  nomeUsuario = '';
  carregando = false;
  erroCarregamento = false;

  metricaGrafico: 'receita' | 'lucro' = 'receita';
  abaGestao: 'producao' | 'financeiro' | 'clinicas' = 'producao';

  readonly hoje = new Date();
  readonly mesAtualNumero = this.hoje.getMonth() + 1;
  readonly anoAtual = this.hoje.getFullYear();

  // KPIs principais
  faturamentoMes = 0;
  faturamentoMesAnterior = 0;
  faturamentoDeltaPct: number | null = null;
  faturamentoDeltaAbs = 0;

  lucroMes = 0;
  lucroMesAnterior = 0;
  despesasMes = 0;
  margemLiquidaPct = 0;
  lucroDeltaPct: number | null = null;

  saldoCaixa = 0;
  aReceber = 0;
  aPagar = 0;
  receitasDashboardMes = 0;
  receitaFaturasMes = 0;

  boletosAtrasadosQtd = 0;
  boletosAtrasadosTotal = 0;

  // Evolução 6 meses (DRE)
  totalReceita6Meses = 0;
  totalLucro6Meses = 0;
  private dreMeses: string[] = [];
  private dreReceitas: number[] = [];
  private dreDespesas: number[] = [];
  private dreLucros: number[] = [];

  // Operação (últimos 30 dias)
  totalTrabalhos30d = 0;
  emProducao30d = 0;
  pendentes30d = 0;
  enviados30d = 0;
  retrabalhos30d = 0;
  taxaQualidadePct = 100;
  taxaRetrabalhoPct = 0;
  topClinicas: Array<{ nome: string; total: number; retrabalhos: number }> = [];

  // Charts
  evolucaoChartData: ChartData<'line'> = { labels: [], datasets: [] };
  evolucaoChartOptions: ChartConfiguration<'line'>['options'] = {};
  comparativoChartData: ChartData<'bar'> = { labels: [], datasets: [] };
  comparativoChartOptions: ChartConfiguration<'bar'>['options'] = {};

  evolucaoTooltip: ChartTooltipState = {
    visivel: false,
    titulo: '',
    x: 0,
    y: 0,
    lado: 'right',
    itens: [],
  };

  comparativoTooltip: ChartTooltipState = {
    visivel: false,
    titulo: '',
    x: 0,
    y: 0,
    lado: 'right',
    itens: [],
  };

  readonly crosshairPlugin: Plugin<'line'> = {
    id: 'odontoprintCrosshair',
    afterDatasetsDraw: (chart) => {
      const activeElements = chart.tooltip?.getActiveElements();
      if (!activeElements || activeElements.length === 0) {
        return;
      }
      const x = activeElements[0].element.x;
      const { top, bottom } = chart.chartArea;
      const ctx = chart.ctx;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(x, top);
      ctx.lineTo(x, bottom);
      ctx.lineWidth = 1;
      ctx.strokeStyle = this.themeService.isDark()
        ? 'rgba(255, 255, 255, 0.24)'
        : 'rgba(15, 23, 42, 0.22)';
      ctx.stroke();
      ctx.restore();
    }
  };

  readonly evolucaoPlugins: Plugin<'line'>[] = [this.crosshairPlugin];

  private dadosJaIniciados = false;
  private destroy$ = new Subject<void>();

  constructor(
    private authUserService: AuthUserService,
    public themeService: CustomizerSettingsService,
    private router: Router,
    private ngZone: NgZone
  ) {}

  get nomeMesAtual(): string {
    return MESES_LONGOS[this.mesAtualNumero - 1] || '';
  }

  get valorDestaqueGrafico(): number {
    return this.metricaGrafico === 'receita' ? this.totalReceita6Meses : this.totalLucro6Meses;
  }

  get deltaDestaqueGrafico(): number | null {
    return this.metricaGrafico === 'receita' ? this.faturamentoDeltaPct : this.lucroDeltaPct;
  }

  get segmentosBarraAtual(): SegmentoBarra[] {
    if (this.abaGestao === 'producao') {
      const total = Math.max(1, this.emProducao30d + this.pendentes30d + this.enviados30d + this.retrabalhos30d);
      return [
        { label: 'Em Produção', percentual: Math.max(8, Math.round((this.emProducao30d / total) * 100)), tom: 'claro' },
        { label: 'Pendentes', percentual: Math.max(8, Math.round((this.pendentes30d / total) * 100)), tom: 'medio' },
        { label: 'Retrabalhos', percentual: Math.max(8, Math.round((this.retrabalhos30d / total) * 100)), tom: 'forte' },
        { label: 'Enviados', percentual: Math.max(12, Math.round((this.enviados30d / total) * 100)), tom: 'destaque' },
      ];
    }

    if (this.abaGestao === 'financeiro') {
      const total = Math.max(1, this.aReceber + this.aPagar + this.boletosAtrasadosTotal + Math.max(0, this.receitasDashboardMes));
      return [
        { label: 'Recebido', percentual: Math.max(12, Math.round((Math.max(0, this.receitasDashboardMes) / total) * 100)), tom: 'destaque' },
        { label: 'A Receber', percentual: Math.max(10, Math.round((this.aReceber / total) * 100)), tom: 'claro' },
        { label: 'A Pagar', percentual: Math.max(10, Math.round((this.aPagar / total) * 100)), tom: 'medio' },
        { label: 'Vencidos', percentual: Math.max(8, Math.round((this.boletosAtrasadosTotal / total) * 100)), tom: 'forte' },
      ];
    }

    const totalClinicas = Math.max(1, this.topClinicas.reduce((acc, c) => acc + c.total, 0));
    const tons: Array<'destaque' | 'claro' | 'medio' | 'forte'> = ['destaque', 'claro', 'medio', 'forte'];
    if (this.topClinicas.length === 0) {
      return [{ label: 'Sem movimentação', percentual: 100, tom: 'medio' }];
    }
    return this.topClinicas.map((c, idx) => ({
      label: c.nome,
      percentual: Math.max(10, Math.round((c.total / totalClinicas) * 100)),
      tom: tons[idx % tons.length],
    }));
  }

  get cardsGestaoAtual(): MiniStatCard[] {
    if (this.abaGestao === 'producao') {
      return [
        {
          label: 'Em Produção',
          valor: String(this.emProducao30d),
          detalhe: 'trabalhos ativos',
          rota: '/l/trabalho',
          destaque: 'neutro',
        },
        {
          label: 'Pendentes / Aguard.',
          valor: String(this.pendentes30d),
          detalhe: 'na fila inicial',
          rota: '/l/trabalho',
          destaque: this.pendentes30d > 0 ? 'alerta' : 'neutro',
        },
        {
          label: 'Enviados (30d)',
          valor: String(this.enviados30d),
          detalhe: 'concluídos',
          rota: '/l/trabalho/concluido',
          destaque: 'positivo',
        },
        {
          label: 'Retrabalhos (30d)',
          valor: String(this.retrabalhos30d),
          detalhe: `${this.taxaRetrabalhoPct.toFixed(1)}% do total`,
          rota: '/l/trabalho/status',
          destaque: this.taxaRetrabalhoPct > 5 ? 'alerta' : 'neutro',
        },
      ];
    }

    if (this.abaGestao === 'financeiro') {
      return [
        {
          label: 'A Receber',
          valor: this.formatarMoedaCompacta(this.aReceber),
          detalhe: 'parcelas abertas',
          rota: '/l/financeiro/contas-a-receber',
          destaque: 'positivo',
        },
        {
          label: 'A Pagar',
          valor: this.formatarMoedaCompacta(this.aPagar),
          detalhe: 'compromissos',
          rota: '/l/financeiro/contas-a-pagar',
          destaque: 'neutro',
        },
        {
          label: 'Boletos Vencidos',
          valor: String(this.boletosAtrasadosQtd),
          detalhe: this.formatarMoedaCompacta(this.boletosAtrasadosTotal),
          rota: '/l/financeiro/boletos-atrasados',
          destaque: this.boletosAtrasadosQtd > 0 ? 'alerta' : 'positivo',
        },
        {
          label: 'Faturamento Faturas',
          valor: this.formatarMoedaCompacta(this.receitaFaturasMes),
          detalhe: `mês de ${this.nomeMesAtual.toLowerCase()}`,
          rota: '/l/faturas',
          destaque: 'neutro',
        },
      ];
    }

    if (this.topClinicas.length === 0) {
      return [
        {
          label: 'Sem registros',
          valor: '0',
          detalhe: 'últimos 30 dias',
          rota: '/l/trabalho/status',
          destaque: 'neutro',
        },
      ];
    }

    return this.topClinicas.map((clinica) => ({
      label: clinica.nome,
      valor: String(clinica.total),
      detalhe: clinica.retrabalhos > 0 ? `${clinica.retrabalhos} retrabalho(s)` : 'sem retrabalhos',
      rota: '/l/trabalho/status',
      destaque: clinica.retrabalhos > 0 ? 'alerta' : 'positivo',
    }));
  }

  ngOnInit(): void {
    this.authUserService.isLogged$
      .pipe(takeUntil(this.destroy$))
      .subscribe((user) => {
        if (!user) {
          this.lerUsuarioLocalFallback();
          return;
        }
        if (user?.nome) {
          this.nomeUsuario = user.nome;
        }
        const adminPerm =
          Array.isArray(user.permissoes) &&
          user.permissoes.includes(AuthUserService.ADMIN);
        this.atualizarEstadoAdmin(adminPerm);
      });

    this.themeService.isDarkTheme$
      .pipe(takeUntil(this.destroy$))
      .subscribe(() => {
        if (this.isAdmin && this.dreMeses.length > 0) {
          this.atualizarGraficos();
        }
      });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private lerUsuarioLocalFallback(): void {
    try {
      const raw = localStorage.getItem('currentUser');
      if (!raw) {
        this.isAdmin = false;
        return;
      }
      const user = JSON.parse(raw);
      if (user?.nome) {
        this.nomeUsuario = user.nome;
      }
      const adminLocal =
        Array.isArray(user?.permissoes) &&
        user.permissoes.includes(AuthUserService.ADMIN);
      this.atualizarEstadoAdmin(adminLocal);
    } catch {
      this.isAdmin = false;
    }
  }

  private atualizarEstadoAdmin(valor: boolean): void {
    this.isAdmin = valor;
    if (valor && !this.dadosJaIniciados) {
      this.dadosJaIniciados = true;
      this.carregarDadosAdmin();
    }
  }

  permite(roles: string[]): boolean {
    return this.authUserService.hasAnyRole(roles);
  }

  selecionarMetricaGrafico(metrica: 'receita' | 'lucro'): void {
    if (this.metricaGrafico === metrica) return;
    this.metricaGrafico = metrica;
    this.ocultarTooltips();
    this.atualizarGraficos();
  }

  private ocultarTooltips(): void {
    this.evolucaoTooltip = { ...this.evolucaoTooltip, visivel: false };
    this.comparativoTooltip = { ...this.comparativoTooltip, visivel: false };
  }

  selecionarAbaGestao(aba: 'producao' | 'financeiro' | 'clinicas'): void {
    this.abaGestao = aba;
  }

  navegarPara(rota: string): void {
    this.router.navigate([rota]);
  }

  async carregarDadosAdmin(): Promise<void> {
    if (!this.isAdmin) return;
    this.carregando = true;
    this.erroCarregamento = false;
    this.ocultarTooltips();

    const fimMes = new Date(this.anoAtual, this.mesAtualNumero - 1, 1);
    const inicio6Meses = new Date(this.anoAtual, this.mesAtualNumero - 6, 1);
    const dataInicioDre = `${inicio6Meses.getFullYear()}-${String(inicio6Meses.getMonth() + 1).padStart(2, '0')}`;
    const dataFimDre = `${fimMes.getFullYear()}-${String(fimMes.getMonth() + 1).padStart(2, '0')}`;

    const fimOperacao = new Date();
    const inicioOperacao = new Date();
    inicioOperacao.setDate(inicioOperacao.getDate() - 30);

    try {
      const [resFin, resDre, resBoletos, resOp] = await Promise.allSettled([
        obterDashboard(undefined, this.mesAtualNumero, this.anoAtual),
        buscarDre({ dataInicio: dataInicioDre, dataFim: dataFimDre, regime: 'competencia' }),
        listarBoletosAtrasados(),
        buscarDashboardStatus(inicioOperacao, fimOperacao),
      ]);

      let algumSucesso = false;

      if (resFin.status === 'fulfilled' && resFin.value?.data) {
        algumSucesso = true;
        this.processarFinanceiro(resFin.value.data);
      }

      if (resDre.status === 'fulfilled' && resDre.value?.data) {
        algumSucesso = true;
        this.processarDre(resDre.value.data);
      }

      if (resBoletos.status === 'fulfilled' && Array.isArray(resBoletos.value?.data)) {
        algumSucesso = true;
        this.processarBoletos(resBoletos.value.data);
      }

      if (resOp.status === 'fulfilled' && resOp.value?.data) {
        algumSucesso = true;
        this.processarOperacao(resOp.value.data);
      }

      this.erroCarregamento = !algumSucesso;
      this.atualizarGraficos();
    } catch (error) {
      console.error('Erro ao carregar dashboard executiva:', error);
      this.erroCarregamento = true;
    } finally {
      this.carregando = false;
    }
  }

  private processarFinanceiro(data: DashboardFinanceiro): void {
    this.saldoCaixa = Number(data.saldoTotal || 0);
    this.aReceber = Number(data.receitasPendentes || 0);
    this.aPagar = Number(data.dividasPendentes || 0);
    this.receitasDashboardMes = Number(data.receitasMes || 0);
  }

  private processarDre(dre: DreResponse): void {
    const meses = Array.isArray(dre.meses) ? dre.meses : [];
    this.dreMeses = meses;
    this.dreReceitas = meses.map((m) => Number(dre.totaisReceitaPorMes?.[m] || 0));
    this.dreDespesas = meses.map((m) => Math.abs(Number(dre.totaisDespesaPorMes?.[m] || 0)));
    this.dreLucros = meses.map((m) => Number(dre.resultadoLiquidoPorMes?.[m] ?? dre.resultadoPorMes?.[m] ?? 0));

    this.totalReceita6Meses = this.dreReceitas.reduce((a, b) => a + b, 0);
    this.totalLucro6Meses = this.dreLucros.reduce((a, b) => a + b, 0);

    const ultimoIdx = meses.length - 1;
    if (ultimoIdx >= 0) {
      const chaveAtual = meses[ultimoIdx];
      this.faturamentoMes = this.dreReceitas[ultimoIdx];
      this.despesasMes = this.dreDespesas[ultimoIdx];
      this.lucroMes = this.dreLucros[ultimoIdx];
      this.receitaFaturasMes = Number(dre.totaisReceitaFaturasPorMes?.[chaveAtual] || 0);
      this.margemLiquidaPct = this.faturamentoMes > 0 ? (this.lucroMes / this.faturamentoMes) * 100 : 0;
    }

    const anteriorIdx = meses.length - 2;
    if (anteriorIdx >= 0) {
      this.faturamentoMesAnterior = this.dreReceitas[anteriorIdx];
      this.lucroMesAnterior = this.dreLucros[anteriorIdx];
      this.faturamentoDeltaAbs = this.faturamentoMes - this.faturamentoMesAnterior;
      this.faturamentoDeltaPct = this.calcularVariacaoPct(this.faturamentoMes, this.faturamentoMesAnterior);
      this.lucroDeltaPct = this.calcularVariacaoPct(this.lucroMes, this.lucroMesAnterior);
    } else {
      this.faturamentoDeltaPct = null;
      this.lucroDeltaPct = null;
      this.faturamentoDeltaAbs = 0;
    }
  }

  private processarBoletos(boletos: BoletoAtrasado[]): void {
    this.boletosAtrasadosQtd = boletos.length;
    this.boletosAtrasadosTotal = boletos.reduce(
      (acc, b) => acc + Number(b.valorTotalComJuros ?? b.valorRestante ?? b.valor ?? 0),
      0
    );
  }

  private processarOperacao(op: any): void {
    this.totalTrabalhos30d = Number(op.totalTrabalhos || 0);
    this.retrabalhos30d = Number(op.totalRetrabalhos || 0);
    this.taxaRetrabalhoPct = this.totalTrabalhos30d > 0 ? (this.retrabalhos30d / this.totalTrabalhos30d) * 100 : 0;
    this.taxaQualidadePct = Math.max(0, 100 - this.taxaRetrabalhoPct);

    const statusGeral: Record<string, number> = op.statusGeral || {};
    const statusProducao = [
      'MODELAGEM', 'IMPRESSAO_PROVA', 'IMPRESSAO_CARGA_CERAMICA',
      'IMPRESSAO_BIOSPLINT_PLACA', 'FRESAGEM', 'SINTERIZACAO',
      'MAQUIAGEM', 'PACOTE', 'AGUARDANDO_COLETA'
    ];
    const statusPendente = ['PENDENTE', 'AGUARDANDO_COMPONENTE'];
    const statusConcluido = ['ENVIADO', 'ENVIADO_PROVA', 'PAGAMENTO_RECEBIDO'];

    this.emProducao30d = statusProducao.reduce((acc, s) => acc + Number(statusGeral[s] || 0), 0);
    this.pendentes30d = statusPendente.reduce((acc, s) => acc + Number(statusGeral[s] || 0), 0);
    this.enviados30d = statusConcluido.reduce((acc, s) => acc + Number(statusGeral[s] || 0), 0);

    const clinicas = Array.isArray(op.clinicas) ? op.clinicas : [];
    this.topClinicas = [...clinicas]
      .sort((a, b) => Number(b.totalTrabalhos || 0) - Number(a.totalTrabalhos || 0))
      .slice(0, 4)
      .map((c) => ({
        nome: String(c.nomeEmpresa || 'Clínica').trim(),
        total: Number(c.totalTrabalhos || 0),
        retrabalhos: Number(c.totalRetrabalhos || 0),
      }));
  }

  private atualizarGraficos(): void {
    const dark = this.themeService.isDark();
    const labels = this.dreMeses.map((m) => this.formatarLabelMes(m));
    const seriePrincipal = this.metricaGrafico === 'receita' ? this.dreReceitas : this.dreLucros;
    const tituloSerie = this.metricaGrafico === 'receita' ? 'Receita' : 'Lucro Líquido';

    const dpr = typeof window !== 'undefined' ? Math.max(window.devicePixelRatio || 1, 2) : 2;
    const gridColor = dark ? 'rgba(255, 255, 255, 0.06)' : 'rgba(15, 23, 42, 0.07)';
    const tickColor = dark ? '#7c8596' : '#64748b';
    const lineColor = dark ? '#d7dce5' : '#4f46e5';
    const pointBg = dark ? '#ffffff' : '#4f46e5';
    const pointBorder = dark ? '#111419' : '#ffffff';
    const receitaBarColor = dark ? '#e2e8f0' : '#4f46e5';
    const despesaBarColor = dark ? '#64748b' : '#94a3b8';
    const lucroBarColor = '#22c55e';

    this.evolucaoChartData = {
      labels,
      datasets: [
        {
          label: tituloSerie,
          data: seriePrincipal,
          fill: true,
          tension: 0.34,
          borderWidth: 2,
          borderColor: lineColor,
          pointRadius: 3,
          pointHoverRadius: 6,
          pointBackgroundColor: pointBg,
          pointBorderColor: pointBorder,
          pointBorderWidth: 2,
          backgroundColor: (ctx: ScriptableContext<'line'>) => {
            const chart = ctx.chart;
            const { ctx: canvasCtx, chartArea } = chart;
            if (!chartArea) {
              return dark ? 'rgba(226, 232, 240, 0.08)' : 'rgba(79, 70, 229, 0.1)';
            }
            const gradient = canvasCtx.createLinearGradient(0, chartArea.top, 0, chartArea.bottom);
            if (dark) {
              gradient.addColorStop(0, 'rgba(226, 232, 240, 0.18)');
              gradient.addColorStop(0.65, 'rgba(226, 232, 240, 0.04)');
              gradient.addColorStop(1, 'rgba(226, 232, 240, 0)');
            } else {
              gradient.addColorStop(0, 'rgba(79, 70, 229, 0.16)');
              gradient.addColorStop(0.65, 'rgba(79, 70, 229, 0.03)');
              gradient.addColorStop(1, 'rgba(79, 70, 229, 0)');
            }
            return gradient;
          },
        },
      ],
    };

    this.evolucaoChartOptions = {
      responsive: true,
      maintainAspectRatio: false,
      devicePixelRatio: dpr,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { display: false },
        tooltip: {
          enabled: false,
          external: (context: { chart: Chart; tooltip: TooltipModel<'line'> }) => {
            this.atualizarTooltipExterno(context, 'evolucao', {
              receitaBarColor: lineColor,
              despesaBarColor,
              lucroBarColor,
              tituloSerie,
            });
          },
        },
      },
      scales: {
        x: {
          grid: { display: false },
          border: { display: false },
          ticks: { color: tickColor, font: { size: 12, weight: 'bold' }, padding: 8 },
        },
        y: {
          grid: { color: gridColor },
          border: { display: false, dash: [4, 4] },
          ticks: {
            color: tickColor,
            font: { size: 11 },
            padding: 8,
            maxTicksLimit: 5,
            callback: (value) => this.formatarEixoCompacto(Number(value)),
          },
        },
      },
    };

    this.comparativoChartData = {
      labels,
      datasets: [
        {
          label: 'Receita',
          data: this.dreReceitas,
          backgroundColor: receitaBarColor,
          borderRadius: 4,
          barThickness: 6,
          categoryPercentage: 0.65,
          barPercentage: 0.85,
        },
        {
          label: 'Despesa',
          data: this.dreDespesas,
          backgroundColor: despesaBarColor,
          borderRadius: 4,
          barThickness: 6,
          categoryPercentage: 0.65,
          barPercentage: 0.85,
        },
        {
          label: 'Lucro',
          data: this.dreLucros.map((v) => Math.max(0, v)),
          backgroundColor: lucroBarColor,
          borderRadius: 4,
          barThickness: 6,
          categoryPercentage: 0.65,
          barPercentage: 0.85,
        },
      ],
    };

    this.comparativoChartOptions = {
      responsive: true,
      maintainAspectRatio: false,
      devicePixelRatio: dpr,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { display: false },
        tooltip: {
          enabled: false,
          external: (context: { chart: Chart; tooltip: TooltipModel<'bar'> }) => {
            this.atualizarTooltipExterno(context, 'comparativo', {
              receitaBarColor,
              despesaBarColor,
              lucroBarColor,
              tituloSerie,
            });
          },
        },
      },
      scales: {
        x: {
          grid: { display: false },
          border: { display: false },
          ticks: { color: tickColor, font: { size: 11 } },
        },
        y: {
          display: false,
          grid: { display: false },
        },
      },
    };
  }

  private atualizarTooltipExterno(
    context: { chart: Chart; tooltip: TooltipModel<any> },
    alvo: 'evolucao' | 'comparativo',
    cores: { receitaBarColor: string; despesaBarColor: string; lucroBarColor: string; tituloSerie: string }
  ): void {
    const { chart, tooltip } = context;
    const atual = alvo === 'evolucao' ? this.evolucaoTooltip : this.comparativoTooltip;

    if (tooltip.opacity === 0 || !tooltip.dataPoints?.length) {
      if (atual.visivel) {
        this.ngZone.run(() => {
          if (alvo === 'evolucao') {
            this.evolucaoTooltip = { ...this.evolucaoTooltip, visivel: false };
          } else {
            this.comparativoTooltip = { ...this.comparativoTooltip, visivel: false };
          }
        });
      }
      return;
    }

    const idx = tooltip.dataPoints[0].dataIndex;
    const titulo = this.formatarLabelMes(this.dreMeses[idx] || tooltip.title?.[0] || '');
    const receita = this.dreReceitas[idx] ?? 0;
    const despesa = this.dreDespesas[idx] ?? 0;
    const lucro = this.dreLucros[idx] ?? 0;

    const itens: ChartTooltipItem[] =
      alvo === 'evolucao' && this.metricaGrafico === 'lucro'
        ? [{ label: 'Lucro', valor: this.formatarMoedaCompleta(lucro), cor: cores.lucroBarColor }]
        : [
            { label: 'Receita', valor: this.formatarMoedaCompleta(receita), cor: cores.receitaBarColor },
            { label: 'Despesa', valor: this.formatarMoedaCompleta(despesa), cor: cores.despesaBarColor },
            { label: 'Lucro', valor: this.formatarMoedaCompleta(lucro), cor: cores.lucroBarColor },
          ];

    const chartWidth = chart.width || 300;
    const chartHeight = chart.height || 185;
    const abreDireita = tooltip.caretX <= chartWidth * 0.56;
    const lado: 'right' | 'left' = abreDireita ? 'right' : 'left';
    const x = Math.round(abreDireita ? tooltip.caretX + 14 : tooltip.caretX - 14);
    const margemY = itens.length > 1 ? 54 : 36;
    const y = Math.round(Math.min(Math.max(tooltip.caretY, margemY), Math.max(margemY, chartHeight - margemY)));

    if (atual.visivel && atual.titulo === titulo && atual.x === x && atual.y === y && atual.lado === lado) {
      return;
    }

    this.ngZone.run(() => {
      const novoEstado: ChartTooltipState = { visivel: true, titulo, x, y, lado, itens };
      if (alvo === 'evolucao') {
        this.evolucaoTooltip = novoEstado;
      } else {
        this.comparativoTooltip = novoEstado;
      }
    });
  }

  private calcularVariacaoPct(atual: number, anterior: number): number | null {
    if (!anterior || Math.abs(anterior) < 0.01) return null;
    return ((atual - anterior) / Math.abs(anterior)) * 100;
  }

  private formatarLabelMes(chave: string): string {
    const texto = String(chave || '').trim();
    if (!texto) return '';
    if (texto.includes('/')) {
      const [mesStr, anoStr] = texto.split('/');
      const mesIdx = parseInt(mesStr, 10) - 1;
      const mes = MESES_CURTOS[mesIdx];
      if (mes && anoStr) return `${mes}/${anoStr.slice(-2)}`;
      return texto;
    }
    if (texto.includes('-')) {
      const [anoStr, mesStr] = texto.split('-');
      const mesIdx = parseInt(mesStr, 10) - 1;
      const mes = MESES_CURTOS[mesIdx];
      if (mes && anoStr) return `${mes}/${anoStr.slice(-2)}`;
    }
    return texto;
  }

  formatarMoedaCompleta(valor: number): string {
    return new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: 'BRL',
      maximumFractionDigits: 0,
    }).format(Number(valor || 0));
  }

  formatarMoedaCompacta(valor: number): string {
    const num = Number(valor || 0);
    const abs = Math.abs(num);
    if (abs >= 1_000_000) {
      return `R$ ${(num / 1_000_000).toFixed(1).replace('.', ',')}M`;
    }
    if (abs >= 10_000) {
      return `R$ ${(num / 1_000).toFixed(1).replace('.', ',')}k`;
    }
    return this.formatarMoedaCompleta(num);
  }

  private formatarEixoCompacto(valor: number): string {
    const abs = Math.abs(valor);
    if (abs >= 1_000_000) return `${(valor / 1_000_000).toFixed(1)}M`;
    if (abs >= 1_000) return `${Math.round(valor / 1_000)}k`;
    return String(Math.round(valor));
  }

  formatarDeltaPct(delta: number | null): string {
    if (delta === null) return '0,0%';
    return `${Math.abs(delta).toFixed(1).replace('.', ',')}%`;
  }
}
