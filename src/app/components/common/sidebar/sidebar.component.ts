import { AfterViewInit, Component, ElementRef, HostListener, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { filter } from 'rxjs/operators';
import { ToggleService } from '../header/toggle.service';
import { CustomizerSettingsService } from 'src/app/pages/externalComponents/customizer-settings/customizer-settings.service';
import { AuthUserService } from 'src/app/serviceStorage/authUser.service';

export type SistemaAtivo = 'padrao' | 'impressao';
const CHAVE_ULTIMA_ROTA_PADRAO = 'odontoprint_ultima_rota_padrao';

@Component({
    selector: 'app-sidebar',
    templateUrl: './sidebar.component.html',
    styleUrls: ['./sidebar.component.scss']
})
export class SidebarComponent implements OnInit, AfterViewInit, OnDestroy {

    @ViewChild('systemTrigger') systemTrigger?: ElementRef<HTMLButtonElement>;
    @ViewChild('systemPopover') systemPopover?: ElementRef<HTMLElement>;
    @ViewChild('systemMenuGroup') systemMenuGroup?: ElementRef<HTMLElement>;

    panelOpenState = false;

    isToggled = false;

    sistemaSelecionado: SistemaAtivo = 'padrao';
    sistemaMenuAberto = false;
    anuncioSistema = '';

    readonly usandoFallbackManual =
        typeof HTMLElement !== 'undefined' && !('popover' in HTMLElement.prototype);

    private readonly temInvokerNativo =
        typeof HTMLButtonElement !== 'undefined' && 'commandForElement' in HTMLButtonElement.prototype;

    private readonly temFocusGroupNativo =
        typeof HTMLElement !== 'undefined' && 'focusGroup' in HTMLElement.prototype;

    private openSource: 'pointer' | 'keyboard' = 'pointer';
    private closeFeedbackTimer: ReturnType<typeof setTimeout> | null = null;
    private subs = new Subscription();

    constructor(
        private toggleService: ToggleService,
        public themeService: CustomizerSettingsService,
        private authUserService: AuthUserService,
        private router: Router,
    ) {
        this.subs.add(
            this.toggleService.isToggled$.subscribe(isToggled => {
                this.isToggled = isToggled;
            })
        );
    }

    get sistemaAtualLabel(): string {
        return this.sistemaSelecionado === 'impressao'
            ? 'Odontoprint Impressão'
            : 'Sistema Padrão';
    }

    ngOnInit(): void {
        this.sincronizarSistemaPorRota(this.router.url);

        this.subs.add(
            this.router.events
                .pipe(filter((event): event is NavigationEnd => event instanceof NavigationEnd))
                .subscribe(event => {
                    this.sincronizarSistemaPorRota(event.urlAfterRedirects || event.url);
                    if (this.sistemaMenuAberto) {
                        this.fecharMenuSistemas(false);
                    }
                })
        );
    }

    ngAfterViewInit(): void {
        const groupEl = this.systemMenuGroup?.nativeElement;
        if (groupEl && !this.temFocusGroupNativo) {
            // Fallback para navegadores sem focusgroup nativo (mantem roles dos itens)
            groupEl.setAttribute('role', 'menu');
        }
    }

    ngOnDestroy(): void {
        this.subs.unsubscribe();
        if (this.closeFeedbackTimer) {
            clearTimeout(this.closeFeedbackTimer);
            this.closeFeedbackTimer = null;
        }
    }

    private sincronizarSistemaPorRota(url: string): void {
        if (!url) {
            return;
        }
        if (url.startsWith('/l/impressao')) {
            this.sistemaSelecionado = 'impressao';
            return;
        }

        this.sistemaSelecionado = 'padrao';
        if (url.startsWith('/l/')) {
            try {
                sessionStorage.setItem(CHAVE_ULTIMA_ROTA_PADRAO, url);
            } catch {
                // Ignora caso sessionStorage esteja indisponível
            }
        }
    }

    onTriggerPointerDown(): void {
        this.openSource = 'pointer';
    }

    onTriggerClick(event: MouseEvent): void {
        if (this.closeFeedbackTimer) {
            clearTimeout(this.closeFeedbackTimer);
            this.closeFeedbackTimer = null;
        }

        if (this.temInvokerNativo && !this.usandoFallbackManual) {
            // commandfor/command="toggle-popover" controla a abertura/fechamento nativamente
            return;
        }

        event.preventDefault();
        if (!this.usandoFallbackManual) {
            this.alternarPopoverNativo();
            return;
        }

        if (this.sistemaMenuAberto) {
            this.fecharMenuSistemas(false);
        } else {
            this.abrirFallbackManual();
        }
    }

    onTriggerKeydown(event: KeyboardEvent): void {
        if (event.key === 'Enter' || event.key === ' ') {
            if (!this.sistemaMenuAberto) {
                this.openSource = 'keyboard';
            }
            return;
        }

        if (event.key === 'ArrowDown') {
            event.preventDefault();
            if (this.sistemaMenuAberto) {
                this.focarItemMenu(0);
            } else {
                this.openSource = 'keyboard';
                this.systemTrigger?.nativeElement.click();
            }
            return;
        }

        if (event.key === 'Escape' && this.sistemaMenuAberto) {
            event.preventDefault();
            this.fecharMenuSistemas(true);
        }
    }

    onPopoverToggle(event: Event): void {
        const popoverEl = this.systemPopover?.nativeElement;
        const toggleEvent = event as Event & { newState?: string };
        const aberto = toggleEvent.newState === 'open';
        this.sistemaMenuAberto = aberto;

        if (aberto) {
            if (popoverEl && !this.suportaAnchorPositioning()) {
                this.posicionarPopoverFallback(popoverEl);
            }

            if (this.openSource === 'keyboard') {
                this.openSource = 'pointer';
                requestAnimationFrame(() => this.focarItemMenu(0));
            } else {
                // Mantém o foco no trigger após abertura por ponteiro para preservar ArrowDown
                this.systemTrigger?.nativeElement.focus({ preventScroll: true });
            }
        } else {
            this.openSource = 'pointer';
            if (popoverEl) {
                popoverEl.style.left = '';
                popoverEl.style.top = '';
            }
        }
    }

    onPopoverKeydown(event: KeyboardEvent): void {
        if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            this.fecharMenuSistemas(true);
            return;
        }

        if (event.key === 'Tab') {
            // Retorna o foco ao trigger para que o Tab siga a ordem natural sem prender no menu
            this.systemTrigger?.nativeElement.focus({ preventScroll: true });
            this.fecharMenuSistemas(false);
            return;
        }

        if (event.key === 'Home') {
            event.preventDefault();
            event.stopPropagation();
            this.focarItemMenu(0);
            return;
        }

        if (event.key === 'End') {
            event.preventDefault();
            event.stopPropagation();
            this.focarItemMenu(-1);
            return;
        }

        if (!this.temFocusGroupNativo && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
            event.preventDefault();
            event.stopImmediatePropagation();
            this.moverFocoMenu(event.key === 'ArrowDown' ? 1 : -1);
        }
    }

    onMenuItemPointerMove(event: PointerEvent): void {
        const btn = event.currentTarget as HTMLButtonElement | null;
        if (!btn) {
            return;
        }
        const hit = document.elementFromPoint(event.clientX, event.clientY);
        if (hit && btn.contains(hit) && document.activeElement !== btn) {
            btn.focus({ preventScroll: true });
        }
    }

    selecionarSistema(sistema: SistemaAtivo, event?: Event): void {
        const mudandoParaOutro = this.sistemaSelecionado !== sistema;
        this.sistemaSelecionado = sistema;

        if (sistema === 'impressao') {
            this.anuncioSistema = mudandoParaOutro
                ? 'Sistema alterado para Odontoprint Impressão.'
                : 'Odontoprint Impressão já está selecionado.';
        } else {
            this.anuncioSistema = mudandoParaOutro
                ? 'Sistema alterado para Sistema Padrão.'
                : 'Sistema Padrão já está selecionado.';
        }

        const veioDoTeclado = event instanceof MouseEvent ? event.detail === 0 : true;
        if (this.closeFeedbackTimer) {
            clearTimeout(this.closeFeedbackTimer);
        }

        // Pequeno intervalo para o usuário visualizar a marca de seleção antes de fechar/navegar
        this.closeFeedbackTimer = setTimeout(() => {
            this.closeFeedbackTimer = null;
            if (sistema === 'impressao') {
                this.fecharMenuSistemas(false);
                this.fecharMobile();
                if (!this.router.url.startsWith('/l/impressao')) {
                    this.router.navigate(['/l/impressao']);
                }
                return;
            }

            const naTelaImpressao = this.router.url.startsWith('/l/impressao');
            this.fecharMenuSistemas(!naTelaImpressao && veioDoTeclado);
            this.fecharMobile();

            if (naTelaImpressao) {
                this.router.navigateByUrl(this.obterDestinoPadrao());
            }
        }, 240);
    }

    @HostListener('document:focusin', ['$event'])
    onDocumentFocusIn(event: FocusEvent): void {
        if (!this.sistemaMenuAberto) {
            return;
        }
        const alvo = event.target as Node | null;
        if (!alvo) {
            return;
        }
        const dentroTrigger = this.systemTrigger?.nativeElement.contains(alvo);
        const dentroPopover = this.systemPopover?.nativeElement.contains(alvo);
        if (!dentroTrigger && !dentroPopover) {
            this.fecharMenuSistemas(false);
        }
    }

    @HostListener('document:click', ['$event'])
    onDocumentClick(event: MouseEvent): void {
        if (!this.sistemaMenuAberto || !this.usandoFallbackManual) {
            return;
        }
        const alvo = event.target as Node | null;
        if (!alvo) {
            return;
        }
        const dentroTrigger = this.systemTrigger?.nativeElement.contains(alvo);
        const dentroPopover = this.systemPopover?.nativeElement.contains(alvo);
        if (!dentroTrigger && !dentroPopover) {
            this.fecharMenuSistemas(false);
        }
    }

    private alternarPopoverNativo(): void {
        const popoverEl = this.systemPopover?.nativeElement as (HTMLElement & {
            togglePopover?: (options?: boolean | { source?: HTMLElement }) => boolean;
        }) | undefined;
        const triggerEl = this.systemTrigger?.nativeElement;
        if (!popoverEl || !popoverEl.togglePopover) {
            return;
        }
        try {
            popoverEl.togglePopover(triggerEl ? { source: triggerEl } : undefined);
        } catch {
            popoverEl.togglePopover();
        }
    }

    private abrirFallbackManual(): void {
        this.sistemaMenuAberto = true;
        const popoverEl = this.systemPopover?.nativeElement;
        if (popoverEl) {
            this.posicionarPopoverFallback(popoverEl);
        }
        if (this.openSource === 'keyboard') {
            this.openSource = 'pointer';
            requestAnimationFrame(() => this.focarItemMenu(0));
        }
    }

    private fecharMenuSistemas(restaurarFocoTrigger: boolean): void {
        if (restaurarFocoTrigger) {
            this.systemTrigger?.nativeElement.focus({ preventScroll: true });
        }

        if (!this.usandoFallbackManual) {
            const popoverEl = this.systemPopover?.nativeElement as (HTMLElement & {
                hidePopover?: () => void;
            }) | undefined;
            if (popoverEl && popoverEl.matches(':popover-open') && popoverEl.hidePopover) {
                popoverEl.hidePopover();
            }
        }

        this.sistemaMenuAberto = false;
        this.openSource = 'pointer';
    }

    private suportaAnchorPositioning(): boolean {
        return (
            typeof CSS !== 'undefined' &&
            typeof CSS.supports === 'function' &&
            CSS.supports('position-area', 'block-end')
        );
    }

    private posicionarPopoverFallback(popoverEl: HTMLElement): void {
        const triggerEl = this.systemTrigger?.nativeElement;
        if (!triggerEl || typeof window === 'undefined') {
            return;
        }
        const rect = triggerEl.getBoundingClientRect();
        const margemViewport = 12;
        const popWidth = Math.max(popoverEl.offsetWidth || 250, 236);
        const popHeight = Math.max(popoverEl.offsetHeight || 156, 140);

        let top = rect.bottom + 6;
        if (top + popHeight > window.innerHeight - margemViewport && rect.top - popHeight - 6 >= margemViewport) {
            top = rect.top - popHeight - 6;
        }
        top = Math.max(margemViewport, Math.min(top, window.innerHeight - popHeight - margemViewport));

        let left = rect.left;
        if (left + popWidth > window.innerWidth - margemViewport) {
            left = Math.max(margemViewport, rect.right - popWidth);
        }
        left = Math.max(margemViewport, Math.min(left, window.innerWidth - popWidth - margemViewport));

        popoverEl.style.left = `${Math.round(left)}px`;
        popoverEl.style.top = `${Math.round(top)}px`;
    }

    private obterItensMenuHabilitados(): HTMLButtonElement[] {
        const groupEl = this.systemMenuGroup?.nativeElement;
        if (!groupEl) {
            return [];
        }
        return Array.from(groupEl.querySelectorAll<HTMLButtonElement>('button[role="menuitemradio"]'))
            .filter(btn => !btn.disabled && btn.getAttribute('aria-disabled') !== 'true');
    }

    private focarItemMenu(indice: number): void {
        const itens = this.obterItensMenuHabilitados();
        if (itens.length === 0) {
            return;
        }
        const alvo = indice < 0 ? itens[itens.length - 1] : itens[Math.min(indice, itens.length - 1)];
        alvo.focus({ preventScroll: true });
    }

    private moverFocoMenu(direcao: 1 | -1): void {
        const itens = this.obterItensMenuHabilitados();
        if (itens.length === 0) {
            return;
        }
        const atual = itens.indexOf(document.activeElement as HTMLButtonElement);
        const proximo = atual < 0
            ? (direcao > 0 ? 0 : itens.length - 1)
            : (atual + direcao + itens.length) % itens.length;
        itens[proximo].focus({ preventScroll: true });
    }

    private obterDestinoPadrao(): string {
        try {
            const rotaSalva = sessionStorage.getItem(CHAVE_ULTIMA_ROTA_PADRAO);
            if (rotaSalva && rotaSalva.startsWith('/l/') && !rotaSalva.startsWith('/l/impressao')) {
                return rotaSalva;
            }
        } catch {
            // Fallback padrão abaixo
        }
        return '/l/home';
    }

    toggle() {
        this.toggleService.toggle();
    }

    fecharMobile() {
        if (typeof window !== 'undefined' && window.innerWidth < 992) {
            this.toggleService.setToggleStatus(false);
        }
    }

    onSidebarClick(event: MouseEvent) {
        const target = event.target as HTMLElement;
        if (target && target.closest('.sidemenu-link, a[routerLink]')) {
            this.fecharMobile();
        }
    }

    toggleSidebarTheme() {
        this.themeService.toggleSidebarTheme();
    }

    toggleHideSidebarTheme() {
        this.themeService.toggleHideSidebarTheme();
    }

    permite(permission: string[]) {
      return this.authUserService.hasAnyRole(permission);
    }

}
