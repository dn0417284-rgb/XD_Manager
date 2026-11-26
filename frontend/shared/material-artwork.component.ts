import { Component, Input } from '@angular/core';
import { MaterialKind } from './figma-store-data';

@Component({
  selector: 'app-material-artwork',
  template: `
    <svg class="material-artwork" [class.material-artwork-hero]="hero" viewBox="0 0 400 240"
      [attr.role]="decorative ? null : 'img'"
      [attr.aria-hidden]="decorative ? 'true' : null"
      [attr.aria-label]="decorative ? null : label || defaultLabel">
      <defs>
        <linearGradient [attr.id]="sackGradient" x2="1" y2="1"><stop stop-color="#e9e0cb"/><stop offset="1" stop-color="#c1b393"/></linearGradient>
        <linearGradient [attr.id]="metalGradient" x2="0.3" y2="1"><stop stop-color="#a1aeb3"/><stop offset=".45" stop-color="#566c77"/><stop offset="1" stop-color="#263e4c"/></linearGradient>
      </defs>
      <ellipse cx="206" cy="209" rx="113" ry="13" fill="#162d3b" opacity=".1"/>
      @if (kind === 'cement') {
        <g transform="translate(120 16) rotate(-7 80 100)">
          <path d="M16 9 136 9 148 194Q82 210 3 194L10 25Z" [attr.fill]="'url(#' + sackGradient + ')'"/>
          <path d="M16 9 136 9 128 20 23 20Z" fill="#b3a78e"/>
          <path d="m10 71 131 0 4 69H6Z" fill="#e96426"/>
          <path d="m15 24-4 164M131 25l9 164" stroke="#b7aa8f" fill="none"/>
          <text x="76" y="96" text-anchor="middle" fill="white" font-weight="700" font-size="12" letter-spacing="3">XD MANAGER</text>
          <text x="76" y="125" text-anchor="middle" fill="white" font-weight="800" font-size="29">PCB40</text>
          <text x="76" y="166" text-anchor="middle" fill="#35483d" font-weight="700" font-size="13" letter-spacing="2">XI MĂNG</text>
          <text x="76" y="186" text-anchor="middle" fill="#35483d" font-size="10">KHỐI LƯỢNG TỊNH 50 KG</text>
        </g>
      } @else if (kind === 'steel') {
        <g transform="translate(35 45) rotate(-15 160 90)">
          @for (bar of steelBars; track bar.id) {
            <g [attr.transform]="'translate(' + bar.x + ' ' + bar.y + ')'"><rect x="15" y="24" width="280" height="20" rx="10" [attr.fill]="'url(#' + metalGradient + ')'"/>
              @for (rib of steelRibs; track rib) { <path [attr.d]="'m' + (27 + rib * 13) + ' 25-5 16'" stroke="#b5c0c2" stroke-width="2" opacity=".5"/> }
              <ellipse cx="294" cy="34" rx="6" ry="10" fill="#3a505d"/>
            </g>
          }
          <path d="m133 24 5 112m10-112 5 112" stroke="#c4b594" stroke-width="5"/>
        </g>
      } @else {
        <g transform="translate(53 38)">
          @for (brick of brickLayers; track brick.id) {
            <g [attr.transform]="'translate(' + brick.x + ' ' + brick.y + ')'"><path d="m0 24 57-28 113 25-57 31Z" fill="#df916a"/><path d="m0 24 113 28v54L0 77Z" fill="#bf623e"/><path d="m113 52 57-31v54l-57 31Z" fill="#9e462d"/>
              @for (hole of brickHoles; track hole) { <ellipse [attr.cx]="20 + hole * 25" [attr.cy]="52 + hole * 6" rx="7" ry="12" fill="#743921"/> }
              <path d="m8 34 98 25M8 69l98 25" stroke="#d47b50" stroke-width="2"/>
            </g>
          }
        </g>
      }
    </svg>
  `,
})
export class MaterialArtworkComponent {
  @Input() kind: MaterialKind = 'cement';
  @Input() hero = false;
  @Input() decorative = false;
  @Input() label = '';

  readonly steelBars = Array.from({ length: 9 }, (_, id) => ({ id, x: id % 3 * 18, y: Math.floor(id / 3) * 29 + id % 3 * 6 }));
  readonly steelRibs = Array.from({ length: 20 }, (_, index) => index);
  readonly brickLayers = [{ id: 0, x: 0, y: 85 }, { id: 1, x: 99, y: 80 }, { id: 2, x: 55, y: 28 }];
  readonly brickHoles = [0, 1, 2, 3];
  private static nextId = 0;
  private readonly instanceId = ++MaterialArtworkComponent.nextId;
  readonly sackGradient = `material-sack-${this.instanceId}`;
  readonly metalGradient = `material-metal-${this.instanceId}`;

  get defaultLabel() {
    return this.kind === 'cement' ? 'Bao xi măng PCB40' : this.kind === 'steel' ? 'Bó thép xây dựng' : 'Gạch đất nung 4 lỗ';
  }
}
