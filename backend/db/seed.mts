import { inArray } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Client } from 'pg';
import { databaseConnectionString } from './connection.mts';
import { categories, inventory, products, shippingMethods } from './schema.mts';

const demoCategories = [
  {
    slug: 'yen-tho',
    name: 'Yến thô',
    description: 'Tổ yến còn lông, cần làm sạch trước khi chế biến.',
  },
  {
    slug: 'yen-tinh-che',
    name: 'Yến tinh chế',
    description: 'Yến đã làm sạch và định hình thành tai.',
  },
  {
    slug: 'yen-rut-long',
    name: 'Yến rút lông',
    description: 'Tổ yến được rút lông và giữ dáng tai.',
  },
  {
    slug: 'yen-chung-san',
    name: 'Yến chưng sẵn',
    description: 'Yến chưng đóng hũ theo từng khẩu phần.',
  },
  { slug: 'set-qua-tang', name: 'Set quà tặng', description: 'Hộp yến đóng gói để biếu tặng.' },
];

const demoProducts = [
  {
    slug: 'yen-tho-25g',
    categorySlug: 'yen-tho',
    name: 'Yến thô 25 g',
    description: 'Tổ yến thô đóng hộp 25 g, phù hợp khi muốn tự làm sạch và chế biến.',
    priceVnd: 690000,
    weightGrams: 25,
    quantity: 18,
    featured: true,
  },
  {
    slug: 'yen-tho-50g',
    categorySlug: 'yen-tho',
    name: 'Yến thô 50 g',
    description: 'Tổ yến thô đóng hộp 50 g, có thể chia nhỏ để chế biến nhiều lần.',
    priceVnd: 1290000,
    weightGrams: 50,
    quantity: 10,
  },
  {
    slug: 'yen-tinh-che-10g',
    categorySlug: 'yen-tinh-che',
    name: 'Yến tinh chế 10 g',
    description: 'Tai yến đã làm sạch, đóng hộp 10 g.',
    priceVnd: 420000,
    weightGrams: 10,
    quantity: 28,
  },
  {
    slug: 'yen-tinh-che-30g',
    categorySlug: 'yen-tinh-che',
    name: 'Yến tinh chế 30 g',
    description: 'Tai yến tinh chế đóng hộp 30 g để chia thành nhiều phần chưng.',
    priceVnd: 1150000,
    weightGrams: 30,
    quantity: 14,
    featured: true,
  },
  {
    slug: 'yen-rut-long-20g',
    categorySlug: 'yen-rut-long',
    name: 'Yến rút lông 20 g',
    description: 'Yến rút lông giữ dáng tổ, đóng hộp 20 g.',
    priceVnd: 920000,
    weightGrams: 20,
    quantity: 12,
  },
  {
    slug: 'yen-rut-long-50g',
    categorySlug: 'yen-rut-long',
    name: 'Yến rút lông 50 g',
    description: 'Yến rút lông giữ dáng tổ, quy cách hộp 50 g.',
    priceVnd: 2180000,
    weightGrams: 50,
    quantity: 0,
  },
  {
    slug: 'yen-chung-duong-phen-70g',
    categorySlug: 'yen-chung-san',
    name: 'Yến chưng đường phèn 70 g',
    description: 'Yến chưng vị đường phèn. 70 g là khối lượng tịnh của một hũ.',
    priceVnd: 95000,
    weightGrams: 70,
    quantity: 40,
    featured: true,
  },
  {
    slug: 'yen-chung-khong-duong-70g',
    categorySlug: 'yen-chung-san',
    name: 'Yến chưng không đường 70 g',
    description: 'Yến chưng đóng hũ không thêm đường. Khối lượng tịnh mỗi hũ là 70 g.',
    priceVnd: 95000,
    weightGrams: 70,
    quantity: 35,
  },
  {
    slug: 'set-qua-yen-chung-6-hu',
    categorySlug: 'set-qua-tang',
    name: 'Set quà yến chưng 6 hũ',
    description: 'Hộp quà gồm sáu hũ yến chưng, mỗi hũ có khối lượng tịnh 70 g.',
    priceVnd: 590000,
    weightGrams: 420,
    quantity: 16,
    featured: true,
  },
  {
    slug: 'set-qua-yen-tinh-che-50g',
    categorySlug: 'set-qua-tang',
    name: 'Set quà yến tinh chế 50 g',
    description: 'Hộp quà gồm hai hộp yến tinh chế, mỗi hộp 25 g.',
    priceVnd: 1950000,
    weightGrams: 50,
    quantity: 6,
  },
];

async function seedDemo(): Promise<number> {
  const client = new Client({
    connectionString: databaseConnectionString(),
    connectionTimeoutMillis: 5000,
  });
  try {
    await client.connect();
    const db = drizzle(client);
    return await db.transaction(async (tx) => {
      await tx
        .insert(categories)
        .values(demoCategories)
        .onConflictDoNothing({ target: categories.slug });
      const savedCategories = await tx
        .select({ id: categories.id, slug: categories.slug })
        .from(categories)
        .where(
          inArray(
            categories.slug,
            demoCategories.map(({ slug }) => slug),
          ),
        );
      const categoryIds = new Map(savedCategories.map(({ slug, id }) => [slug, id]));
      const quantities = new Map(demoProducts.map(({ slug, quantity }) => [slug, quantity]));
      const inserted = await tx
        .insert(products)
        .values(
          demoProducts.map((product) => {
            const categoryId = categoryIds.get(product.categorySlug);
            if (!categoryId) throw new Error('Thiếu danh mục cho sản phẩm demo.');
            return {
              categoryId,
              slug: product.slug,
              name: product.name,
              description: product.description,
              priceVnd: product.priceVnd,
              weightGrams: product.weightGrams,
              featured: product.featured,
            };
          }),
        )
        .onConflictDoNothing({ target: products.slug })
        .returning({ id: products.id, slug: products.slug });
      if (inserted.length > 0) {
        await tx.insert(inventory).values(
          inserted.map(({ id, slug }) => {
            const quantity = quantities.get(slug);
            if (quantity === undefined) throw new Error('Thiếu tồn kho cho sản phẩm demo.');
            return { productId: id, quantity };
          }),
        );
      }
      await tx
        .insert(shippingMethods)
        .values([
          { scope: 'ho_chi_minh_city', name: 'Giao nội thành TP.HCM', feeVnd: 25000 },
          { scope: 'nationwide', name: 'Giao toàn quốc', feeVnd: 40000 },
        ])
        .onConflictDoNothing({ target: shippingMethods.scope });
      return inserted.length;
    });
  } finally {
    await client.end();
  }
}

try {
  const inserted = await seedDemo();
  console.log(`Đã thêm ${inserted} sản phẩm demo mới.`);
} catch (error) {
  const code = error && typeof error === 'object' && 'code' in error ? error.code : undefined;
  console.error(
    'Không thể nạp dữ liệu demo. Kiểm tra DATABASE_URL và chạy migration trước.',
    code ?? '',
  );
  process.exitCode = 1;
}
