import { Component, Input } from '@angular/core';
import { MaterialKind } from './figma-store-data';

@Component({
  selector: 'app-material-artwork',
  templateUrl: './material-artwork.component.html',
  styleUrl: './material-artwork.component.css',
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
    if (this.kind === 'tile') return 'Gạch lát nền';
    if (this.kind === 'pipe') return 'Ống nhựa';
    if (this.kind === 'paint') return 'Thùng sơn';
    if (this.kind === 'coil') return 'Thép cuộn';
    return this.kind === 'cement' ? 'Bao xi măng' : this.kind === 'steel' ? 'Thép xây dựng' : this.kind === 'sand' ? 'Cát xây dựng' : this.kind === 'stone' ? 'Đá xây dựng' : 'Gạch xây dựng';
  }
}
