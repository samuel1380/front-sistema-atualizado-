import { Component, OnDestroy, OnInit } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { CustomizerSettingsService } from '../externalComponents/customizer-settings/customizer-settings.service';

interface ModuloPrevisto {
  icone: string;
  titulo: string;
  descricao: string;
  status: string;
}

@Component({
  selector: 'app-odontoprint-impressao',
  templateUrl: './odontoprint-impressao.component.html',
  styleUrls: ['./odontoprint-impressao.component.scss']
})
export class OdontoprintImpressaoComponent implements OnInit, OnDestroy {

  readonly modulosPrevistos: ModuloPrevisto[] = [
    {
      icone: 'print',
      titulo: 'Filas de Impressão 3D',
      descricao: 'Organização de lotes, prioridades e acompanhamento visual do fluxo de impressão.',
      status: 'Em breve'
    },
    {
      icone: 'layers',
      titulo: 'Materiais e Resinas',
      descricao: 'Registro de materiais, calibrações e configurações específicas por tipo de impressão.',
      status: 'Em breve'
    },
    {
      icone: 'precision_manufacturing',
      titulo: 'Estações de Trabalho',
      descricao: 'Visão dedicada para equipamentos de impressão, liberações e conferência final.',
      status: 'Em breve'
    }
  ];

  constructor(
    private router: Router,
    private titleService: Title,
    public themeService: CustomizerSettingsService
  ) {}

  ngOnInit(): void {
    this.titleService.setTitle('Odontoprint Impressão | Odontoprint');
  }

  ngOnDestroy(): void {
    this.titleService.setTitle('Odontoprint');
  }

  voltarSistemaPadrao(): void {
    let destino = '/l/home';
    try {
      const ultimaRota = sessionStorage.getItem('odontoprint_ultima_rota_padrao');
      if (ultimaRota && ultimaRota.startsWith('/l/') && !ultimaRota.startsWith('/l/impressao')) {
        destino = ultimaRota;
      }
    } catch {
      destino = '/l/home';
    }
    this.router.navigateByUrl(destino);
  }
}

