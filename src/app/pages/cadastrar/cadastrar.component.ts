import { Component, inject } from '@angular/core';
import { FormControl, FormGroupDirective, NgForm, Validators } from '@angular/forms';
import { ErrorStateMatcher } from '@angular/material/core';
import { ActivatedRoute, Router } from '@angular/router';
import { buscarCadastroComplementar, buscarEmpresa, buscarInfosCadastroComplementar, cadastrarCadastroComplementar, cadastrarEmpresa, editarEmpresa } from '../../../services/empresa.service';
import { MatDialog } from '@angular/material/dialog';
import { DialogCadastroComponent } from '../../components/dialog-cadastro/dialog-cadastro.component';
import { ErroTenteMaisTardeComponent } from '../../components/erro-tente-mais-tarde/erro-tente-mais-tarde.component';
import { buscarCEP } from '../../../services/localidade.service';
import { CpfCnpjValidator } from './cpf-cnpj.validator';
import { DialogCadastroSucessoComponent } from 'src/app/components/dialog-cadastro-sucesso/dialog-cadastro-sucesso.component';
import { MatSnackBar } from '@angular/material/snack-bar';
import { buscarAssociacoesPorEmpresa, cadastrarEmpresaTabelaPreco, atualizarEmpresaTabelaPreco, desativarAssociacao } from '../../../services/empresaTabelaPreco.service';
import { buscarTabelasMatriz, buscarVersoesTabela } from '../../../services/tabelaPrecoProduto.service';
import { format } from 'date-fns';
import { extrairMensagemErroApi } from '../../../services/financeiro.fatura.service';

export class MyErrorStateMatcher implements ErrorStateMatcher {
  isErrorState(control: FormControl | null, form: FormGroupDirective | NgForm | null): boolean {
    const isSubmitted = form && form.submitted;
    return !!(control && control.invalid && (control.dirty || control.touched || isSubmitted));
  }
}

@Component({
  selector: 'app-cadastrar',
  templateUrl: './cadastrar.component.html',
  styleUrls: ['./cadastrar.component.sass']
})
export class CadastrarComponent {
  idEmpresa: string | null = '';
  empresa: any;

  produtosList: any[] = [];
  componentesList: any[] = [];
  coresList: any[] = [];
  tabelaPrecoProdutoList: any[] = [];
  dentistaEmpresa: any[] = [{ nome: "", email: "" }];

  cadastroComplementarEmpresa: any = null;

  descontoFormControl = new FormControl({ value: '', disabled: false }, []);
  tabelaDePrecoProdutoFormControl = new FormControl({ value: '', disabled: false }, []); // Removido required - agora é opcional
  interfacesTBaseFormControl = new FormControl(false);
  scannerProprioFormControl = new FormControl(false);
  coresControl = new FormControl();

  // Gerenciamento de tabelas de preço com vigência
  associacoesTabelaPreco: any[] = [];
  tabelasDisponiveis: any[] = [];
  mostrarFormularioNovaAssociacao = false;
  associacaoEditando: any = null;

  // Formulário de nova associação
  novaAssociacaoTabelaPrecoFormControl = new FormControl<number | null>(null, [Validators.required]);
  novaAssociacaoDataInicioFormControl = new FormControl<Date | null>(new Date(), [Validators.required]);
  novaAssociacaoDataFimFormControl = new FormControl<Date | null>(null);

  razaoSocialFormControl = new FormControl('', []);
  cnpjFormControl = new FormControl('', [Validators.required, CpfCnpjValidator.validate, Validators.minLength(14), Validators.maxLength(14)]);
  cpfFormControl = new FormControl('', [Validators.required, CpfCnpjValidator.validate, Validators.minLength(11), Validators.maxLength(11)]);
  nomeFantasiaFormControl = new FormControl('', [Validators.required]);
  tipoEmpresaFormControl = new FormControl('', [Validators.required]);
  responsavelTecnicoFormControl = new FormControl("N/A", [Validators.required]);

  cepFormControl = new FormControl({ value: '', disabled: false }, [Validators.required]);
  logradouroFormControl = new FormControl({ value: '', disabled: true }, [Validators.required]);
  complementoFormControl = new FormControl({ value: '', disabled: false });
  bairroFormControl = new FormControl({ value: '', disabled: true }, [Validators.required]);
  cidadeFormControl = new FormControl({ value: '', disabled: true }, [Validators.required]);
  ufFormControl = new FormControl({ value: '', disabled: true }, [Validators.required]);

  contatoOperacionalFormControl = new FormControl("N/A", [Validators.required]);
  telefoneOperacionalFormControl = new FormControl("N/A", [Validators.required]);
  emailOperacionalFormControl = new FormControl('', [Validators.required]);

  contatoFinanceiroFormControl = new FormControl("N/A", [Validators.required]);
  telefoneFinanceiroFormControl = new FormControl("N/A", [Validators.required]);
  emailFinanceiroFormControl = new FormControl("N/A", [Validators.required, Validators.email]);

  numeroDocumentoResponsavel = new FormControl("N/A", [Validators.required]);



  isEmpresa: boolean = false;
  isPessoa: boolean = false;
  private tempoKeyupBuscaCEP: any;

  matcher = new MyErrorStateMatcher();

  aprovado: boolean = false;
  salvando: boolean = false;

  private _snackBar = inject(MatSnackBar);

  constructor(private router: Router, private dialog: MatDialog, private activatedRoute: ActivatedRoute) {
    const idEmpresaString = this.activatedRoute.snapshot.paramMap.get("id")
    this.idEmpresa = idEmpresaString || '';

    if (this.idEmpresa) {
      buscarEmpresa(this.idEmpresa).then((response: any) => {
        this.empresa = response.data;

        this.nomeFantasiaFormControl.setValue(this.empresa.nome);
        this.razaoSocialFormControl.setValue(this.empresa.razaoSocial);
        this.cnpjFormControl.setValue(this.empresa.documento);
        this.cpfFormControl.setValue(this.empresa.documento);
        this.tipoEmpresaFormControl.setValue(this.empresa.tipoEmpresa);

        this.cepFormControl.setValue(this.empresa.cep);
        this.logradouroFormControl.setValue(this.empresa.logradouro);
        this.complementoFormControl.setValue(this.empresa.complemento);
        this.bairroFormControl.setValue(this.empresa.bairro);
        this.cidadeFormControl.setValue(this.empresa.cidade);
        this.ufFormControl.setValue(this.empresa.uf);

        this.responsavelTecnicoFormControl.setValue(this.empresa.responsavelTecnico);
        this.numeroDocumentoResponsavel.setValue(this.empresa.numeroDocumentoResponsavelTecnico);
        this.contatoFinanceiroFormControl.setValue(this.empresa.nomeResponsavelFinanceiro);
        this.telefoneFinanceiroFormControl.setValue(this.empresa.telefoneFinanceiro);
        this.emailFinanceiroFormControl.setValue(this.empresa.emailFinanceiro);
        this.contatoOperacionalFormControl.setValue(this.empresa.nomeResponsavel);
        this.telefoneOperacionalFormControl.setValue(this.empresa.telefone);
        this.emailOperacionalFormControl.setValue(this.empresa.email);

        this.isEmpresa = this.empresa.tipoEmpresa === 'clinica_odontologica' || this.empresa.tipoEmpresa === 'laboratorio_protese_dentaria';
        this.isPessoa = this.empresa.tipoEmpresa === 'cirurgiao_dentista';
        this.aprovado = this.empresa.aprovada;
      })


      buscarCadastroComplementar(this.idEmpresa).then((response: any) => {
        if (response.status === 200) {
          this.cadastroComplementarEmpresa = response.data;

          this.dentistaEmpresa = Array.apply([], this.cadastroComplementarEmpresa?.dentistaEmpresa);
          this.descontoFormControl.setValue(this.cadastroComplementarEmpresa?.porcentagemDesconto);
          this.tabelaDePrecoProdutoFormControl.setValue(this.cadastroComplementarEmpresa?.tabelaPrecoProduto?.idTabelaPrecoProduto);
          this.interfacesTBaseFormControl.setValue(this.cadastroComplementarEmpresa?.utilizaInterfaces);
          this.scannerProprioFormControl.setValue(this.cadastroComplementarEmpresa?.scannerProprio);
        }
      });

      // Carregar associações de tabelas de preço
      this.carregarAssociacoesTabelaPreco();
    }

    buscarInfosCadastroComplementar().then((response: any) => {
      if (!response || !response.data) {
        return;
      }

      this.produtosList = response.data.produtos;
      this.componentesList = response.data.componentes;
      this.coresList = response.data.cores;
      this.tabelaPrecoProdutoList = response.data.tabelaPrecoProduto;

    });

    // Carregar tabelas disponíveis (matriz e versões)
    this.carregarTabelasDisponiveis();
  }

  ngOnChanges() {
    if (!this.idEmpresa) {
      return;
    }
  }

  async onSubmitButton(event: Event) {
    event.preventDefault();
    event.stopPropagation();

    if (this.salvando) {
      return;
    }

    if (
      !this.idEmpresa &&
      this.mostrarFormularioNovaAssociacao &&
      this.novaAssociacaoTabelaPrecoFormControl.value !== null &&
      this.novaAssociacaoTabelaPrecoFormControl.value !== undefined
    ) {
      const associacaoAdicionada = await this.salvarAssociacaoTabelaPreco();
      if (!associacaoAdicionada) {
        return;
      }
    }

    if (this.validaCadastro()) {
      return;
    }

    if (
      this.idEmpresa &&
      this.mostrarFormularioNovaAssociacao &&
      this.novaAssociacaoTabelaPrecoFormControl.value !== null &&
      this.novaAssociacaoTabelaPrecoFormControl.value !== undefined
    ) {
      const associacaoSalva = await this.salvarAssociacaoTabelaPreco();
      if (!associacaoSalva) {
        return;
      }
    }

    let cadastroEmpresaPayload = {};

    if (this.isEmpresa) {
      cadastroEmpresaPayload = {
        nome: this.nomeFantasiaFormControl.value,
        razaoSocial: this.nomeFantasiaFormControl.value,
        documento: this.cnpjFormControl.value,
        tipoEmpresa: this.tipoEmpresaFormControl.value,
        responsavelTecnico: this.responsavelTecnicoFormControl.value,
        numeroDocumentoResponsavelTecnico: this.numeroDocumentoResponsavel.value,
        nomeResponsavelFinanceiro: this.contatoFinanceiroFormControl.value,
        telefoneFinanceiro: this.telefoneFinanceiroFormControl.value,
        emailFinanceiro: (this.emailFinanceiroFormControl.value || '').trim(),
        nomeResponsavel: this.contatoOperacionalFormControl.value,
        telefone: this.telefoneOperacionalFormControl.value,
        email: (this.emailOperacionalFormControl.value || '').trim(),

        cep: this.cepFormControl.value?.toString().trim(),
        logradouro: this.logradouroFormControl.value,
        bairro: this.bairroFormControl.value,
        cidade: this.cidadeFormControl.value,
        uf: this.ufFormControl.value
      }
    } else {
      cadastroEmpresaPayload = {
        nome: this.nomeFantasiaFormControl.value,
        razaoSocial: this.nomeFantasiaFormControl.value,
        documento: this.cpfFormControl.value,
        tipoEmpresa: this.tipoEmpresaFormControl.value,
        responsavelTecnico: this.responsavelTecnicoFormControl.value,
        numeroDocumentoResponsavelTecnico: this.numeroDocumentoResponsavel.value,
        nomeResponsavelFinanceiro: this.contatoFinanceiroFormControl.value,
        telefoneFinanceiro: this.telefoneFinanceiroFormControl.value,
        emailFinanceiro: (this.emailFinanceiroFormControl.value || '').trim(),
        nomeResponsavel: this.contatoOperacionalFormControl.value,
        telefone: this.telefoneOperacionalFormControl.value,
        email: (this.emailOperacionalFormControl.value || '').trim(),

        cep: this.cepFormControl.value?.toString().trim(),
        logradouro: this.logradouroFormControl.value,
        bairro: this.bairroFormControl.value,
        cidade: this.cidadeFormControl.value,
        uf: this.ufFormControl.value
      }
    }

    this.salvando = true;
    try {
      let result;
      if(!this.empresa) {
        result = await cadastrarEmpresa(cadastroEmpresaPayload);
      } else {
        result = await editarEmpresa(this.empresa.idEmpresa, cadastroEmpresaPayload);
      }

      if (result.status == 201 || result.status == 200) {
        const idEmpresaSalva = result.data?.idEmpresa ?? this.empresa?.idEmpresa ?? this.idEmpresa;
        if (idEmpresaSalva) {
          this.idEmpresa = String(idEmpresaSalva);
          this.empresa = {
            ...(this.empresa || {}),
            ...(result.data || {}),
            idEmpresa: Number(idEmpresaSalva),
          };
        }
        await this.onSubmitCadastroComplementar(String(idEmpresaSalva), cadastroEmpresaPayload);
        return;
      }

    }
    catch (e: any) {
      console.error('Erro ao salvar empresa', e);
      let mensagem = extrairMensagemErroApi(e, 'Erro ao cadastrar empresa. Verifique os dados e tente novamente.');
      if (mensagem === 'Email inválido') {
        mensagem = 'Já existe uma empresa cadastrada com este e-mail (ou o e-mail informado é inválido).';
      }
      this._snackBar.open(mensagem, 'Fechar', {
        horizontalPosition: 'end',
        verticalPosition: 'top',
        duration: 7 * 1000
      });
    } finally {
      this.salvando = false;
    }
  }

  private obterIdTabelaPrecoPadrao(): number | undefined {
    const associacoesAtivas = (this.associacoesTabelaPreco || []).filter(
      (assoc) => assoc && assoc.ativo !== 0 && assoc.ativo !== false && assoc.idTabelaPrecoProduto
    );

    if (associacoesAtivas.length > 0) {
      const vigente = associacoesAtivas.find((assoc) => {
        const status = this.calcularStatusAssociacao(assoc);
        return status === 'Vigente' || status.startsWith('Vence');
      });
      const escolhida = vigente || associacoesAtivas[0];
      return Number(escolhida.idTabelaPrecoProduto);
    }

    const tabelaRaw = this.tabelaDePrecoProdutoFormControl.value;
    if (tabelaRaw !== null && tabelaRaw !== undefined && String(tabelaRaw).trim() !== '' && !isNaN(Number(tabelaRaw))) {
      return Number(tabelaRaw);
    }

    return undefined;
  }

  private async salvarAssociacoesPendentes(idEmpresaNum: number): Promise<boolean> {
    const pendentes = (this.associacoesTabelaPreco || []).filter((assoc) => assoc?._pendente);
    if (pendentes.length === 0) {
      return true;
    }

    for (const assoc of pendentes) {
      const payload: any = {
        idEmpresa: idEmpresaNum,
        idTabelaPrecoProduto: Number(assoc.idTabelaPrecoProduto),
        dataInicio: assoc.dataInicio,
      };
      if (assoc.dataFim) {
        payload.dataFim = assoc.dataFim;
      }

      try {
        const res = await cadastrarEmpresaTabelaPreco(payload);
        if (res?.status === 201 || res?.status === 200) {
          assoc._pendente = false;
          if (res.data?.idEmpresaTabelaPreco) {
            assoc.idEmpresaTabelaPreco = res.data.idEmpresaTabelaPreco;
          }
        }
      } catch (e: any) {
        console.error('Erro ao salvar associação de tabela de preço pendente', e);
        const mensagem = extrairMensagemErroApi(
          e,
          'Empresa cadastrada, mas houve erro ao vincular a tabela de preço.'
        );
        this._snackBar.open(mensagem, 'Fechar', {
          horizontalPosition: 'end',
          verticalPosition: 'top',
          duration: 7 * 1000
        });
        return false;
      }
    }

    return true;
  }

  async onSubmitCadastroComplementar(idEmpresa: string, cadastroEmpresaPayload: any) {
        const idEmpresaNum = Number(idEmpresa);
        const cor = this.coresControl.getRawValue();
        const dentistas = (this.dentistaEmpresa || [])
          .filter((dentista) => (dentista?.nome || '').trim() !== '' || (dentista?.email || '').trim() !== '')
          .map((dentista) => {
            return {
              ...dentista,
              nome: (dentista.nome || '').trim(),
              email: (dentista.email || '').trim(),
              idEmpresa: String(idEmpresaNum)
            };
          });

        const idTabelaPrecoProduto = this.obterIdTabelaPrecoPadrao();

        const dadosComplementaresDto: any = {
          idCadastroComplementarEmpresa: idEmpresaNum,
          porcentagemDesconto: Number(this.descontoFormControl.value || 0),
          utilizaInterfaces: !!this.interfacesTBaseFormControl.value,
          scannerProprio: !!this.scannerProprioFormControl.value,
          produtos: [],
          componentes: [],
          cores: cor ? [{ idCor: cor }] : [],
          dentistas,
        };

        if (idTabelaPrecoProduto !== undefined) {
          dadosComplementaresDto.idTabelaPrecoProduto = idTabelaPrecoProduto;
        }

        try {
          const result = await cadastrarCadastroComplementar(dadosComplementaresDto, String(idEmpresaNum));

          if (result?.status == 201 || result?.status == 200) {
            const associacoesOk = await this.salvarAssociacoesPendentes(idEmpresaNum);
            if (!associacoesOk) {
              return;
            }

            this._snackBar.open('Salvo com sucesso', 'fechar', {
              horizontalPosition: 'end',
              verticalPosition: 'top',
              duration: 5 * 1000
            });
            this.router.navigate(['/l/empresa']);
            return;
          }
        }
        catch (e: any) {
          console.error('Erro ao salvar cadastro complementar', e);
          const mensagem = extrairMensagemErroApi(e, 'Erro ao salvar dados do parceiro');
          this._snackBar.open(mensagem, 'fechar', {
            horizontalPosition: 'end',
            verticalPosition: 'top',
            duration: 7 * 1000
          });
        }
  }

  async onChangeBuscaCEP() {
    if (this.tempoKeyupBuscaCEP) {
      clearTimeout(this.tempoKeyupBuscaCEP);
    }

    this.tempoKeyupBuscaCEP = setTimeout(async () => {
      let cep = this.cepFormControl.value || '';
      cep = cep.replace(/\D/g, '');

      if (cep?.toString().length === 8) {
        const endereco = await buscarCEP(cep);
        if (endereco.status !== 200) {
          return;
        }

        if (endereco.data.logradouro) {
          this.logradouroFormControl.setValue(endereco.data.logradouro);
          this.logradouroFormControl.disable();
        } else {
          this.logradouroFormControl.setValue(endereco.data.logradouro);
          this.logradouroFormControl.enable();
        }

        if (endereco.data.bairro) {
          this.bairroFormControl.setValue(endereco.data.bairro);
          this.bairroFormControl.disable();
        } else {
          this.bairroFormControl.setValue(endereco.data.bairro);
          this.bairroFormControl.enable();
        }

        if (endereco.data.localidade) {
          this.cidadeFormControl.setValue(endereco.data.localidade);
          this.cidadeFormControl.disable();
        } else {
          this.cidadeFormControl.setValue(endereco.data.localidade);
          this.cidadeFormControl.enable();
        }

        if (endereco.data.uf) {
          this.ufFormControl.setValue(endereco.data.uf);
          this.ufFormControl.disable();
        } else {
          this.ufFormControl.setValue(endereco.data.uf);
          this.ufFormControl.enable();
        }

        this.complementoFormControl.enable();
      }
    }, 1500)
  }

  onChangeTipoEmpresa() {
    const value = this.tipoEmpresaFormControl.getRawValue();

    this.isEmpresa = value === 'clinica_odontologica' || value === 'laboratorio_protese_dentaria';
    this.isPessoa = value === 'cirurgiao_dentista';
  }

  private validaCadastro(): boolean {
    const nome = this.nomeFantasiaFormControl.value;
    // const razaoSocial = this.razaoSocialFormControl.value;
    const documento = this.cnpjFormControl.value;
    const tipoEmpresa = this.tipoEmpresaFormControl.value;
    const responsavelTecnico = this.responsavelTecnicoFormControl.value;
    const numeroDocumentoResponsavelTecnico = this.numeroDocumentoResponsavel.value;
    const nomeResponsavelFinanceiro = this.contatoFinanceiroFormControl.value;
    const telefoneFinanceiro = this.telefoneFinanceiroFormControl.value;
    const emailFinanceiro = this.emailFinanceiroFormControl.value;
    const nomeResponsavel = this.contatoOperacionalFormControl.value;
    const telefone = this.telefoneOperacionalFormControl.value;
    const email = this.emailOperacionalFormControl.value;
    const cpf = this.cpfFormControl.value;

    const cep = this.cepFormControl.value;
    const logradouro = this.logradouroFormControl.value;
    const bairro = this.bairroFormControl.value;
    const cidade = this.cidadeFormControl.value;
    const uf = this.ufFormControl.value;
    // Removido validação obrigatória de idTabelaPreco - agora é opcional (pode usar associações com vigência)

    if (!nome || !tipoEmpresa || !logradouro || !responsavelTecnico || !numeroDocumentoResponsavelTecnico
      || !nomeResponsavelFinanceiro || !telefoneFinanceiro || !emailFinanceiro || !nomeResponsavel || !telefone || !email
      || this.isEmpresa && !documento || this.isPessoa && !cpf
      || !cep || !logradouro || !bairro || !cidade || !uf) {

      if (this.isEmpresa) {
        this.razaoSocialFormControl.markAllAsTouched();
        this.cnpjFormControl.markAllAsTouched();
      } else if (this.isPessoa) {
        this.cpfFormControl.markAllAsTouched();
      }

      this.nomeFantasiaFormControl.markAllAsTouched();
      this.tipoEmpresaFormControl.markAllAsTouched();
      this.logradouroFormControl.markAllAsTouched();
      this.responsavelTecnicoFormControl.markAllAsTouched();
      this.numeroDocumentoResponsavel.markAllAsTouched();
      this.contatoFinanceiroFormControl.markAllAsTouched();
      this.telefoneFinanceiroFormControl.markAllAsTouched();
      this.emailFinanceiroFormControl.markAllAsTouched();
      this.contatoOperacionalFormControl.markAllAsTouched();
      this.telefoneOperacionalFormControl.markAllAsTouched();
      this.emailOperacionalFormControl.markAllAsTouched();

      this.cepFormControl.markAllAsTouched();
      this.logradouroFormControl.markAllAsTouched();
      this.bairroFormControl.markAllAsTouched();
      this.cidadeFormControl.markAllAsTouched();
      this.ufFormControl.markAllAsTouched();
      // Removido markAllAsTouched de tabelaDePrecoProdutoFormControl - não é mais obrigatório

      return true;
    }

    return false;
  }



  // hasActiveProduto(idProduto: number) {
  //   return this.produtosEmpresa?.some((produto: { idProduto: number }) => produto.idProduto == idProduto);
  // }

  // hasActiveComponent(idComponente: number) {
  //   const componenteEmpresa: any[] = this.cadastroComplementarEmpresa?.componenteEmpresa;

  //   return componenteEmpresa?.some(componente => componente.idComponente == idComponente);
  // }

  // async setProduto(checked: boolean, idProduto: number) {
  //   if (checked) {
  //     this.produtosEmpresa.push({ idProduto });
  //   } else {
  //     const index = this.produtosEmpresa.map((produto: any) => produto.idProduto).indexOf(idProduto);
  //     this.produtosEmpresa.splice(index, 1);
  //   }
  // }

  // async setComponentes(checked: boolean, idComponente: number) {
  //   if (checked) {
  //     this.componenteEmpresa.push({ idComponente });
  //   } else {
  //     const index = this.componenteEmpresa.map((componente: any) => componente.idComponente).indexOf(idComponente);
  //     this.componenteEmpresa.splice(index, 1);
  //   }
  // }

  async setDentistaEmpresa(event: any, tipoCampo: string, dentista: any) {
    event.preventDefault();
    event.stopPropagation();
    dentista[tipoCampo] = event.target.value;
  }

  async removeDentista(event: Event, dentista: any) {
    event.preventDefault();
    event.stopPropagation();

    const index = this.dentistaEmpresa.indexOf(dentista);

    this.dentistaEmpresa.splice(index, 1);
  }

  async addDentista(event: Event) {
    event.preventDefault();
    event.stopPropagation();

    this.dentistaEmpresa.push({ nome: "", email: "" });
  }

  // Métodos para gerenciamento de tabelas de preço com vigência
  async carregarAssociacoesTabelaPreco() {
    if (!this.idEmpresa) return;

    try {
      const response = await buscarAssociacoesPorEmpresa(parseInt(this.idEmpresa));
      if (response.status === 200) {
        const pendentes = (this.associacoesTabelaPreco || []).filter((a) => a?._pendente);
        const doBackend = response.data
          ? (Array.isArray(response.data) ? response.data : [response.data])
          : [];
        this.associacoesTabelaPreco = [...pendentes, ...doBackend];
      }
    } catch (error) {
      console.error('Erro ao carregar associações de tabela de preço:', error);
    }
  }

  async carregarTabelasDisponiveis() {
    try {
      const response = await buscarTabelasMatriz();
      if (response.status === 200) {
        const tabelasMatriz = response.data || [];
        this.tabelasDisponiveis = [];

        // Adicionar matrizes
        for (const matriz of tabelasMatriz) {
          this.tabelasDisponiveis.push({
            idTabelaPrecoProduto: matriz.idTabelaPrecoProduto,
            nome: matriz.nome,
            nomeOriginal: matriz.nome,
            isMatriz: true,
            numeroVersao: null
          });

          // Adicionar versões de cada matriz
          try {
            const versoesResponse = await buscarVersoesTabela(matriz.idTabelaPrecoProduto);
            if (versoesResponse.status === 200 && versoesResponse.data) {
              const versoes = Array.isArray(versoesResponse.data) ? versoesResponse.data : [versoesResponse.data];
              versoes.forEach((versao: any) => {
                if (versao.ativo !== 0 && versao.ativo !== false) {
                  this.tabelasDisponiveis.push({
                    idTabelaPrecoProduto: versao.idTabelaPrecoProduto,
                    nome: `${matriz.nome} - Versão ${versao.numeroVersao || 'N/A'}`,
                    nomeOriginal: versao.nome || matriz.nome,
                    isMatriz: false,
                    numeroVersao: versao.numeroVersao
                  });
                }
              });
            }
          } catch (error) {
            console.error(`Erro ao carregar versões da matriz ${matriz.idTabelaPrecoProduto}:`, error);
          }
        }
      }
    } catch (error) {
      console.error('Erro ao carregar tabelas disponíveis:', error);
    }
  }

  abrirFormularioNovaAssociacao(event?: Event) {
    if (event) {
      event.preventDefault();
      event.stopPropagation();
    }
    this.associacaoEditando = null;
    this.novaAssociacaoTabelaPrecoFormControl.setValue(null);
    this.novaAssociacaoDataInicioFormControl.setValue(new Date());
    this.novaAssociacaoDataFimFormControl.setValue(null);
    this.mostrarFormularioNovaAssociacao = true;
  }

  /**
   * Converte uma data do backend (string ou Date) para Date em UTC preservando apenas o dia
   */
  private parseDataParaDatePicker(data: string | Date | null): Date | null {
    if (!data) return null;
    
    let dataDate: Date;
    if (typeof data === 'string') {
      // Extrair apenas a parte da data (YYYY-MM-DD)
      const match = data.match(/^(\d{4})-(\d{2})-(\d{2})/);
      if (match) {
        const ano = parseInt(match[1], 10);
        const mes = parseInt(match[2], 10) - 1; // Mês é 0-indexed
        const dia = parseInt(match[3], 10);
        // Criar Date em UTC e depois converter para timezone local para o datepicker
        dataDate = new Date(Date.UTC(ano, mes, dia, 12, 0, 0, 0)); // Usar meio-dia para evitar problemas de timezone
      } else {
        dataDate = new Date(data);
      }
    } else {
      dataDate = data;
    }
    
    // Extrair ano, mês e dia em UTC e criar nova data no timezone local para o datepicker
    const ano = dataDate.getUTCFullYear();
    const mes = dataDate.getUTCMonth();
    const dia = dataDate.getUTCDate();
    
    // Criar data no timezone local para o datepicker funcionar corretamente
    return new Date(ano, mes, dia);
  }

  abrirFormularioEditarAssociacao(associacao: any, event?: Event) {
    if (event) {
      event.preventDefault();
      event.stopPropagation();
    }
    this.associacaoEditando = associacao;
    this.novaAssociacaoTabelaPrecoFormControl.setValue(associacao.idTabelaPrecoProduto);
    this.novaAssociacaoDataInicioFormControl.setValue(this.parseDataParaDatePicker(associacao.dataInicio));
    this.novaAssociacaoDataFimFormControl.setValue(this.parseDataParaDatePicker(associacao.dataFim));
    this.mostrarFormularioNovaAssociacao = true;
  }

  cancelarFormularioAssociacao(event?: Event) {
    if (event) {
      event.preventDefault();
      event.stopPropagation();
    }
    this.mostrarFormularioNovaAssociacao = false;
    this.associacaoEditando = null;
    this.novaAssociacaoTabelaPrecoFormControl.reset();
    this.novaAssociacaoDataInicioFormControl.setValue(new Date());
    this.novaAssociacaoDataFimFormControl.setValue(null);
  }

  validarDatasAssociacao(): boolean {
    const dataInicio = this.novaAssociacaoDataInicioFormControl.value;
    const dataFim = this.novaAssociacaoDataFimFormControl.value;

    if (dataInicio && dataFim) {
      const inicio = new Date(dataInicio);
      const fim = new Date(dataFim);
      inicio.setHours(0, 0, 0, 0);
      fim.setHours(0, 0, 0, 0);

      if (fim <= inicio) {
        this.novaAssociacaoDataFimFormControl.setErrors({ dataInvalida: true });
        return false;
      }
    }

    // Limpar erro se a validação passou
    if (this.novaAssociacaoDataFimFormControl.hasError('dataInvalida')) {
      const errors = { ...this.novaAssociacaoDataFimFormControl.errors };
      delete errors['dataInvalida'];
      this.novaAssociacaoDataFimFormControl.setErrors(Object.keys(errors).length > 0 ? errors : null);
    }
    return true;
  }

  private normalizarDataParaDiaUTC(data: string | Date | null | undefined): Date | null {
    if (!data) return null;
    if (typeof data === 'string') {
      const match = data.match(/^(\d{4})-(\d{2})-(\d{2})/);
      if (match) {
        return new Date(Date.UTC(parseInt(match[1], 10), parseInt(match[2], 10) - 1, parseInt(match[3], 10), 0, 0, 0, 0));
      }
      const d = new Date(data);
      return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 0, 0, 0, 0));
    }
    return new Date(Date.UTC(data.getFullYear(), data.getMonth(), data.getDate(), 0, 0, 0, 0));
  }

  private datasSobrepoem(inicio1: Date, fim1: Date | null, inicio2: Date, fim2: Date | null): boolean {
    if (!fim1) {
      return !fim2 || inicio1.getTime() <= fim2.getTime();
    }
    if (!fim2) {
      return inicio2.getTime() <= fim1.getTime();
    }
    return inicio1.getTime() <= fim2.getTime() && inicio2.getTime() <= fim1.getTime();
  }

  private validarSobreposicaoLocal(dataInicio: Date, dataFim: Date | null, excluirAssociacao?: any): string | null {
    const inicioNovo = this.normalizarDataParaDiaUTC(dataInicio);
    const fimNovo = this.normalizarDataParaDiaUTC(dataFim);
    if (!inicioNovo) return null;

    for (const assoc of this.associacoesTabelaPreco || []) {
      if (assoc === excluirAssociacao) continue;
      if (assoc?.ativo === 0 || assoc?.ativo === false) continue;

      const inicioExistente = this.normalizarDataParaDiaUTC(assoc.dataInicio);
      const fimExistente = this.normalizarDataParaDiaUTC(assoc.dataFim);
      if (!inicioExistente) continue;

      if (this.datasSobrepoem(inicioNovo, fimNovo, inicioExistente, fimExistente)) {
        const inicioTxt = this.formatarDataAssociacao(assoc.dataInicio);
        const fimTxt = assoc.dataFim ? this.formatarDataAssociacao(assoc.dataFim) : 'indefinidamente';
        return `Já existe uma associação vigente para esta empresa no período de ${inicioTxt} a ${fimTxt}. Não é possível criar associações com períodos sobrepostos.`;
      }
    }

    return null;
  }

  async salvarAssociacaoTabelaPreco(event?: Event): Promise<boolean> {
    if (event) {
      event.preventDefault();
      event.stopPropagation();
    }
    if (!this.validarDatasAssociacao()) {
      this._snackBar.open('A data de fim deve ser maior que a data de início', 'Fechar', { duration: 5000 });
      return false;
    }

    if (this.novaAssociacaoTabelaPrecoFormControl.invalid || this.novaAssociacaoDataInicioFormControl.invalid) {
      this.novaAssociacaoTabelaPrecoFormControl.markAllAsTouched();
      this.novaAssociacaoDataInicioFormControl.markAllAsTouched();
      this._snackBar.open('Por favor, preencha todos os campos obrigatórios', 'Fechar', { duration: 5000 });
      return false;
    }

    const dataInicio = this.novaAssociacaoDataInicioFormControl.value!;
    const dataFim = this.novaAssociacaoDataFimFormControl.value;
    const idTabelaSelecionada = Number(this.novaAssociacaoTabelaPrecoFormControl.value!);

    // Função para normalizar data: extrai apenas ano, mês e dia, ignorando hora e timezone
    const normalizarDataParaISO = (data: Date): string => {
      const ano = data.getFullYear();
      const mes = data.getMonth();
      const dia = data.getDate();
      // Criar data em UTC para garantir que seja exatamente a data selecionada
      const dataUTC = new Date(Date.UTC(ano, mes, dia, 0, 0, 0, 0));
      return dataUTC.toISOString();
    };

    const dataInicioISO = normalizarDataParaISO(dataInicio);
    let dataFimISO: string | null = null;
    if (dataFim) {
      const ano = dataFim.getFullYear();
      const mes = dataFim.getMonth();
      const dia = dataFim.getDate();
      // Para data fim, usar fim do dia (23:59:59.999) em UTC
      const dataFimUTC = new Date(Date.UTC(ano, mes, dia, 23, 59, 59, 999));
      dataFimISO = dataFimUTC.toISOString();
    }

    // Durante o cadastro inicial (empresa ainda não salva no banco) ou editando associação pendente,
    // mantém a associação na lista local e persiste automaticamente ao clicar em "Cadastrar".
    if (!this.idEmpresa || this.associacaoEditando?._pendente) {
      const erroSobreposicao = this.validarSobreposicaoLocal(dataInicio, dataFim, this.associacaoEditando);
      if (erroSobreposicao) {
        this._snackBar.open(erroSobreposicao, 'Fechar', {
          duration: 6000,
          horizontalPosition: 'right',
          verticalPosition: 'top'
        });
        return false;
      }

      const tabelaInfo = this.tabelasDisponiveis.find(
        (t) => Number(t.idTabelaPrecoProduto) === idTabelaSelecionada
      );

      const associacaoLocal: any = {
        _localId: this.associacaoEditando?._localId || `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        _pendente: true,
        ativo: 1,
        idTabelaPrecoProduto: idTabelaSelecionada,
        dataInicio: dataInicioISO,
        dataFim: dataFimISO,
        tabelaPrecoProduto: {
          idTabelaPrecoProduto: idTabelaSelecionada,
          nome: tabelaInfo?.nomeOriginal || tabelaInfo?.nome || 'N/A',
          numeroVersao: tabelaInfo?.numeroVersao || null,
        }
      };

      if (this.associacaoEditando) {
        const idx = this.associacoesTabelaPreco.indexOf(this.associacaoEditando);
        if (idx >= 0) {
          this.associacoesTabelaPreco[idx] = associacaoLocal;
        } else {
          this.associacoesTabelaPreco.push(associacaoLocal);
        }
      } else {
        this.associacoesTabelaPreco.push(associacaoLocal);
      }

      this.associacoesTabelaPreco.sort((a, b) => {
        const dA = this.normalizarDataParaDiaUTC(a.dataInicio)?.getTime() || 0;
        const dB = this.normalizarDataParaDiaUTC(b.dataInicio)?.getTime() || 0;
        return dB - dA;
      });

      const estavaEditando = !!this.associacaoEditando;
      this.cancelarFormularioAssociacao();
      this._snackBar.open(
        estavaEditando
          ? 'Associação atualizada na lista!'
          : 'Tabela de preço adicionada! Ela será salva ao concluir o cadastro.',
        'Fechar',
        { duration: 3500 }
      );
      return true;
    }

    const payload: any = {
      idEmpresa: parseInt(this.idEmpresa),
      idTabelaPrecoProduto: idTabelaSelecionada,
      dataInicio: dataInicioISO
    };

    if (dataFimISO) {
      payload.dataFim = dataFimISO;
    } else if (this.associacaoEditando) {
      payload.dataFim = null;
    }

    try {
      let result;
      if (this.associacaoEditando) {
        result = await atualizarEmpresaTabelaPreco(payload, this.associacaoEditando.idEmpresaTabelaPreco);
      } else {
        result = await cadastrarEmpresaTabelaPreco(payload);
      }

      if (result?.status === 201 || result?.status === 200) {
        this._snackBar.open('Associação salva com sucesso!', 'Fechar', { duration: 3000 });
        this.cancelarFormularioAssociacao();
        await this.carregarAssociacoesTabelaPreco();
        return true;
      }
      return false;
    } catch (e: any) {
      console.error('Erro ao salvar associação', e);
      const mensagemErro = extrairMensagemErroApi(e, 'Erro ao salvar associação. Tente novamente.');
      this._snackBar.open(mensagemErro, 'Fechar', { 
        duration: 5000,
        horizontalPosition: 'right',
        verticalPosition: 'top'
      });
      return false;
    }
  }

  async removerAssociacaoTabelaPreco(associacao: any, event?: Event) {
    if (event) {
      event.preventDefault();
      event.stopPropagation();
    }

    if (associacao?._pendente || !associacao?.idEmpresaTabelaPreco) {
      const idx = this.associacoesTabelaPreco.indexOf(associacao);
      if (idx >= 0) {
        this.associacoesTabelaPreco.splice(idx, 1);
      }
      if (this.associacaoEditando === associacao) {
        this.cancelarFormularioAssociacao();
      }
      this._snackBar.open('Tabela de preço removida da lista.', 'Fechar', { duration: 3000 });
      return;
    }

    if (confirm(`Deseja realmente desativar a associação com a tabela "${associacao.tabelaPrecoProduto?.nome || 'N/A'}"?`)) {
      try {
        await desativarAssociacao(associacao.idEmpresaTabelaPreco);
        this._snackBar.open('Associação desativada com sucesso!', 'Fechar', { duration: 3000 });
        await this.carregarAssociacoesTabelaPreco();
      } catch (error: any) {
        console.error('Erro ao desativar associação:', error);
        const mensagemErro = extrairMensagemErroApi(error, 'Erro ao desativar associação. Tente novamente.');
        this._snackBar.open(mensagemErro, 'Fechar', { duration: 5000 });
      }
    }
  }

  calcularStatusAssociacao(associacao: any): string {
    // Usar UTC para evitar problemas de timezone
    const hoje = new Date();
    const hojeUTC = new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth(), hoje.getUTCDate(), 0, 0, 0, 0));

    let dataInicioUTC: Date | null = null;
    let dataFimUTC: Date | null = null;

    if (associacao.dataInicio) {
      const dataInicio = associacao.dataInicio;
      if (typeof dataInicio === 'string') {
        const match = dataInicio.match(/^(\d{4})-(\d{2})-(\d{2})/);
        if (match) {
          const ano = parseInt(match[1], 10);
          const mes = parseInt(match[2], 10) - 1;
          const dia = parseInt(match[3], 10);
          dataInicioUTC = new Date(Date.UTC(ano, mes, dia, 0, 0, 0, 0));
        } else {
          const d = new Date(dataInicio);
          dataInicioUTC = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 0, 0, 0, 0));
        }
      } else {
        const d = new Date(dataInicio);
        dataInicioUTC = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 0, 0, 0, 0));
      }
    }

    if (associacao.dataFim) {
      const dataFim = associacao.dataFim;
      if (typeof dataFim === 'string') {
        const match = dataFim.match(/^(\d{4})-(\d{2})-(\d{2})/);
        if (match) {
          const ano = parseInt(match[1], 10);
          const mes = parseInt(match[2], 10) - 1;
          const dia = parseInt(match[3], 10);
          dataFimUTC = new Date(Date.UTC(ano, mes, dia, 0, 0, 0, 0));
        } else {
          const d = new Date(dataFim);
          dataFimUTC = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 0, 0, 0, 0));
        }
      } else {
        const d = new Date(dataFim);
        dataFimUTC = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 0, 0, 0, 0));
      }
    }

    if (!dataInicioUTC) {
      return 'Indefinido';
    }

    if (hojeUTC < dataInicioUTC) {
      return 'Futura';
    }

    if (dataFimUTC) {
      if (hojeUTC > dataFimUTC) {
        return 'Expirada';
      }

      const diasRestantes = Math.ceil((dataFimUTC.getTime() - hojeUTC.getTime()) / (1000 * 60 * 60 * 24));
      if (diasRestantes <= 30) {
        if (diasRestantes === 0) {
          return 'Vence hoje';
        }
        return `Vence em ${diasRestantes} dias`;
      }
    }

    return 'Vigente';
  }

  formatarDataAssociacao(data: string | Date | null): string {
    if (!data) return 'Vigente indefinidamente';
    
    // Garantir que a data seja tratada em UTC para evitar problemas de timezone
    let dataDate: Date;
    if (typeof data === 'string') {
      // Se for string, extrair apenas a parte da data (YYYY-MM-DD)
      const match = data.match(/^(\d{4})-(\d{2})-(\d{2})/);
      if (match) {
        const ano = parseInt(match[1], 10);
        const mes = parseInt(match[2], 10) - 1; // Mês é 0-indexed
        const dia = parseInt(match[3], 10);
        dataDate = new Date(Date.UTC(ano, mes, dia));
      } else {
        dataDate = new Date(data);
      }
    } else {
      dataDate = data;
    }
    
    // Usar métodos UTC para formatar
    const ano = dataDate.getUTCFullYear();
    const mes = String(dataDate.getUTCMonth() + 1).padStart(2, '0');
    const dia = String(dataDate.getUTCDate()).padStart(2, '0');
    
    return `${dia}/${mes}/${ano}`;
  }
}
