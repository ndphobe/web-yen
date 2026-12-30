import { HttpClient } from '@angular/common/http';
import { Component, computed, ElementRef, inject, output, signal, viewChild } from '@angular/core';
import { firstValueFrom } from 'rxjs';

export type AddressSelection = Record<'province' | 'district' | 'ward', string>;
type AddressField = keyof AddressSelection;
type Mode = 'current' | 'legacy';
interface Place {
  code: number;
  name: string;
}
interface District extends Place {
  wards: Place[];
}
interface Province extends Place {
  districts?: District[];
  wards?: Place[];
}
const noDistrict = 'Không áp dụng';

@Component({
  selector: 'app-address-picker',
  templateUrl: './address-picker.html',
  styleUrl: './address-picker.css',
})
export class AddressPicker {
  private readonly http = inject(HttpClient);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('picker');
  private readonly cache = new Map<Mode, Province[]>();
  private request = 0;
  private opener?: HTMLElement;
  readonly selected = output<AddressSelection>();
  protected readonly mode = signal<Mode>('current');
  protected readonly provinces = signal<Province[]>([]);
  protected readonly loading = signal(false);
  protected readonly failed = signal(false);
  protected readonly province = signal<Province | undefined>(undefined);
  protected readonly district = signal<District | undefined>(undefined);
  protected readonly ward = signal<Place | undefined>(undefined);
  protected readonly wards = computed(() =>
    this.mode() === 'current' ? (this.province()?.wards ?? []) : (this.district()?.wards ?? []),
  );

  open(field: AddressField, initial: AddressSelection, opener: HTMLElement) {
    this.opener = opener;
    this.dialog().nativeElement.showModal();
    const mode =
      initial.district && initial.district !== noDistrict
        ? 'legacy'
        : field === 'district' && !initial.ward
          ? 'legacy'
          : 'current';
    void this.load(mode, initial);
  }

  protected async load(mode: Mode, initial?: AddressSelection) {
    const request = ++this.request;
    this.mode.set(mode);
    this.provinces.set([]);
    this.chooseProvince('');
    this.failed.set(false);
    this.loading.set(true);
    try {
      const provinces =
        this.cache.get(mode) ??
        (await firstValueFrom(this.http.get<Province[]>(`/data/vn-address-${mode}.json`)));
      this.cache.set(mode, provinces);
      if (request !== this.request) return;
      this.provinces.set(provinces);
      const province = provinces.find(({ name }) => name === initial?.province);
      const district = province?.districts?.find(({ name }) => name === initial?.district);
      this.province.set(province);
      this.district.set(district);
      this.ward.set(this.wards().find(({ name }) => name === initial?.ward));
    } catch {
      if (request === this.request) this.failed.set(true);
    } finally {
      if (request === this.request) this.loading.set(false);
    }
  }

  protected chooseProvince(code: string) {
    this.province.set(this.provinces().find((place) => place.code === Number(code)));
    this.chooseDistrict('');
  }

  protected chooseDistrict(code: string) {
    this.district.set(this.province()?.districts?.find((place) => place.code === Number(code)));
    this.ward.set(undefined);
  }

  protected chooseWard(code: string) {
    this.ward.set(this.wards().find((place) => place.code === Number(code)));
  }

  protected apply() {
    const province = this.province();
    const ward = this.ward();
    if (!province || !ward) return;
    this.selected.emit({
      province: province.name,
      district: this.district()?.name ?? noDistrict,
      ward: ward.name,
    });
    this.close();
  }

  protected close() {
    this.dialog().nativeElement.close();
  }

  protected restoreFocus() {
    this.opener?.focus();
  }
}
