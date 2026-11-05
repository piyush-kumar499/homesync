import 'dotenv/config';
import prisma from '../src/lib/prisma';

async function main() {
  const modelNames = Object.keys(prisma).filter(k => !k.startsWith('_') && !k.startsWith('$') && typeof (prisma as any)[k]?.deleteMany === 'function');

  for (const name of modelNames) {
    await (prisma as any)[name].deleteMany();
  }

  const countArr = await Promise.all(modelNames.map(async (name) => {
    const cnt = await (prisma as any)[name].count();
    return { name, cnt };
  }));

  for (const { name, cnt } of countArr) {
    console.log(`  ${name}: ${cnt} rows`);
  }
}

main().catch(console.error).finally(() => prisma.$disconnect());
