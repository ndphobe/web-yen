import { ApprovalDialog } from './approval-dialog';
import { Component, DOCUMENT, inject, OnInit, signal, viewChild } from '@angular/core';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import type {
  AdminCategory,
  AdminProduct,
  CategoryInput,
  ProductInput,
} from '../../../shared/admin.mts';
import { formatVnd } from '../storefront/money';
import { authMessage } from './access';
import { AdminApi } from './admin-api';

const emptyDetails: CategoryInput = { name: '', slug: '', description: '', active: true };

@Component({
  imports: [ApprovalDialog, ReactiveFormsModule, RouterLink],
  templateUrl: './admin-catalog.html',
  styleUrls: ['./account.css', './admin-workspace.css'],
})
export class AdminCatalog implements OnInit {
  private readonly approval = viewChild.required(ApprovalDialog);
  private readonly api = inject(AdminApi);
  private readonly document = inject(DOCUMENT);
  protected readonly categories = signal<AdminCategory[]>([]);
  protected readonly products = signal<AdminProduct[]>([]);
  protected readonly page = signal(1);
  protected readonly more = signal(false);
  protected readonly search = new FormControl('', { nonNullable: true });
  private appliedSearch = '';
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly notice = signal('');
  protected readonly productId = signal<string | undefined>(undefined);
  protected readonly categoryId = signal<string | undefined>(undefined);
  protected readonly price = formatVnd;
  protected readonly categoryForm = new FormGroup({
    name: new FormControl('', { nonNullable: true }),
    slug: new FormControl('', { nonNullable: true }),
    description: new FormControl('', { nonNullable: true }),
    active: new FormControl(true, { nonNullable: true }),
  });
  protected readonly images = new FormArray<
    FormGroup<{
      url: FormControl<string>;
      alt: FormControl<string>;
    }>
  >([]);
  protected readonly productForm = new FormGroup({
    name: new FormControl('', { nonNullable: true }),
    slug: new FormControl('', { nonNullable: true }),
    description: new FormControl('', { nonNullable: true }),
    active: new FormControl(true, { nonNullable: true }),
    categoryId: new FormControl('', { nonNullable: true }),
    priceVnd: new FormControl(0, { nonNullable: true }),
    weightGrams: new FormControl(0, { nonNullable: true }),
    featured: new FormControl(false, { nonNullable: true }),
    images: this.images,
  });

  ngOnInit() {
    void this.load();
  }

  protected find() {
    this.appliedSearch = this.search.value.trim();
    void this.load(1);
  }

  protected async load(page = this.page()) {
    await this.run(async () => this.read(page));
  }

  protected addImage({ url, alt } = { url: '', alt: '' }) {
    this.images.push(
      new FormGroup({
        url: new FormControl(url, { nonNullable: true }),
        alt: new FormControl(alt, { nonNullable: true }),
      }),
    );
  }

  protected editProduct(product?: AdminProduct) {
    this.productId.set(product?.id);
    this.images.clear();
    this.productForm.reset(
      product ?? {
        ...emptyDetails,
        categoryId: '',
        featured: false,
        priceVnd: 0,
        weightGrams: 0,
      },
    );
    for (const image of product?.images ?? []) this.addImage(image);
    if (product) this.document.getElementById('product-name')?.focus();
  }

  protected editCategory(category?: AdminCategory) {
    this.categoryId.set(category?.id);
    this.categoryForm.reset(category ?? emptyDetails);
    if (category) this.document.getElementById('category-name')?.focus();
  }

  protected saveProduct() {
    const values = this.productForm.getRawValue() as ProductInput;
    if (
      !values.name.trim() ||
      !values.slug ||
      !values.categoryId ||
      !values.description.trim() ||
      !Number.isInteger(values.priceVnd) ||
      values.priceVnd < 1 ||
      !Number.isInteger(values.weightGrams) ||
      values.weightGrams < 1 ||
      values.images.some(({ url, alt }) => !url.trim() || !alt.trim())
    ) {
      this.error.set('Điền tên, đường dẫn, danh mục, mô tả, giá, khối lượng và thông tin ảnh.');
      return;
    }
    void this.run(async () => {
      await this.api.saveProduct(values, this.productId());
      this.editProduct();
      this.notice.set('Đã lưu sản phẩm.');
      await this.read(this.page());
    });
  }

  protected saveCategory() {
    const values = this.categoryForm.getRawValue();
    if (!values.name.trim() || !values.slug || !values.description.trim()) {
      this.error.set('Điền tên, đường dẫn và mô tả danh mục.');
      return;
    }
    void this.run(async () => {
      await this.api.saveCategory(values, this.categoryId());
      this.editCategory();
      this.notice.set('Đã lưu danh mục.');
      await this.read(this.page());
    });
  }

  protected async remove(path: 'products' | 'categories', id: string) {
    const product = path === 'products';
    const accepted = await this.approval().ask({
      title: product ? 'Ẩn sản phẩm' : 'Xóa danh mục',
      detail: product
        ? 'Sản phẩm sẽ biến mất khỏi cửa hàng. Bạn có thể bật lại khi cần.'
        : 'Danh mục chỉ có thể xóa khi không còn sản phẩm liên kết.',
      action: product ? 'Ẩn sản phẩm' : 'Xóa danh mục',
      destructive: !product,
    });
    if (!accepted) return;
    void this.run(async () => {
      await this.api.remove(path, id);
      if (product && this.productId() === id) this.editProduct();
      if (!product && this.categoryId() === id) this.editCategory();
      this.notice.set(product ? 'Đã ẩn sản phẩm.' : 'Đã xóa danh mục.');
      await this.read(this.page());
    });
  }

  protected stock(product: AdminProduct, quantity: number) {
    if (!Number.isSafeInteger(quantity) || quantity < 0 || quantity > 2147483647) {
      this.error.set('Tồn kho phải là số nguyên từ 0 đến 2.147.483.647.');
      return;
    }
    void this.run(async () => {
      await this.api.inventory(product.id, product.quantity, quantity);
      this.notice.set(`Đã cập nhật tồn kho cho ${product.name}.`);
      await this.read(this.page());
    });
  }

  private async read(page: number) {
    const [categories, list] = await Promise.all([
      this.api.categories(),
      this.api.products(page, this.appliedSearch),
    ]);
    this.categories.set(categories);
    this.products.set(list.entries);
    this.more.set(list.more);
    this.page.set(page);
  }

  private async run(task: () => Promise<void>) {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    this.notice.set('');
    try {
      await task();
    } catch (error) {
      this.error.set(authMessage(error));
    } finally {
      this.busy.set(false);
    }
  }
}
