import { PrismaClient, AttributeType, RoleName } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

const BADGE_DEFS = [
  { code: "PROJECTS_3", name: "Project Starter", description: "Added 3 projects", icon: "folder", threshold: 3 },
  { code: "PROJECTS_10", name: "Project Pro", description: "Added 10 projects", icon: "folders", threshold: 10 },
  { code: "CVS_1", name: "First CV", description: "Created your first CV", icon: "file", threshold: 1 },
  { code: "CVS_5", name: "CV Collector", description: "Created 5 CVs", icon: "files", threshold: 5 },
  { code: "LIKES_5", name: "Rising Talent", description: "Received 5 likes", icon: "heart", threshold: 5 },
  { code: "LIKES_25", name: "Fan Favorite", description: "Received 25 likes", icon: "star", threshold: 25 },
];

async function main() {
  for (const name of ["CANDIDATE", "RECRUITER", "ADMIN"] as RoleName[]) {
    await prisma.role.upsert({ where: { name }, update: {}, create: { name } });
  }

  for (const b of BADGE_DEFS) {
    await prisma.badge.upsert({
      where: { code: b.code },
      update: { name: b.name, description: b.description, icon: b.icon, threshold: b.threshold },
      create: b,
    });
  }

  const categories = await Promise.all(
    [
      "Personal Information",
      "Certification",
      "Domain Knowledge",
      "Soft Skills",
      "Technical Skills",
      "Education",
      "Work Experience",
    ].map((name) => prisma.attributeCategory.upsert({ where: { name }, update: {}, create: { name } }))
  );

  const cat = Object.fromEntries(categories.map((c) => [c.name, c]));

  const builtIns = [
    { name: "First Name", type: AttributeType.STRING, categoryId: cat["Personal Information"].id, isBuiltIn: true, minLength: 1, maxLength: 80 },
    { name: "Last Name", type: AttributeType.STRING, categoryId: cat["Personal Information"].id, isBuiltIn: true, minLength: 1, maxLength: 80 },
    { name: "Location", type: AttributeType.STRING, categoryId: cat["Personal Information"].id, isBuiltIn: true },
    { name: "Personal Photo", type: AttributeType.IMAGE, categoryId: cat["Personal Information"].id, isBuiltIn: true },
  ];

  const extraAttributes = [
    { name: "IELTS Score", type: AttributeType.NUMERIC, categoryId: cat["Certification"].id, minValue: 0, maxValue: 9 },
    { name: "Remote Work Availability", type: AttributeType.BOOLEAN, categoryId: cat["Work Experience"].id },
    {
      name: "Presentation Skills",
      type: AttributeType.SELECT,
      categoryId: cat["Soft Skills"].id,
      options: ["Beginner", "Intermediate", "Advanced"],
    },
    { name: "GPA", type: AttributeType.NUMERIC, categoryId: cat["Education"].id, minValue: 0, maxValue: 4 },
    { name: "Professional Summary", type: AttributeType.TEXT, categoryId: cat["Personal Information"].id, maxLength: 2000 },
    { name: "React Experience", type: AttributeType.TEXT, categoryId: cat["Technical Skills"].id },
  ];

  for (const item of builtIns) {
    await prisma.attribute.upsert({
      where: { name: item.name },
      update: {},
      create: item as any,
    });
  }

  for (const item of extraAttributes) {
    const { options, ...rest } = item as any;
    const attr = await prisma.attribute.upsert({
      where: { name: item.name },
      update: {},
      create: {
        ...rest,
        options: options ? { create: options.map((label: string, i: number) => ({ label, value: label, sortOrder: i })) } : undefined,
      },
      include: { options: true },
    });
    if (options && attr.options.length === 0) {
      await prisma.attributeOption.createMany({
        data: options.map((label: string, i: number) => ({ attributeId: attr.id, label, value: label, sortOrder: i })),
      });
    }
  }

  const passwordHash = await bcrypt.hash("password123", 12);
  const roles = await prisma.role.findMany();
  const roleId = (name: RoleName) => roles.find((r) => r.name === name)!.id;

  const users = [
    { email: "admin@example.com", displayName: "Admin User", roles: ["ADMIN", "RECRUITER", "CANDIDATE"] as RoleName[] },
    { email: "recruiter@example.com", displayName: "Recruiter User", roles: ["RECRUITER"] as RoleName[] },
    { email: "candidate@example.com", displayName: "Candidate User", roles: ["CANDIDATE"] as RoleName[] },
  ];

  for (const u of users) {
    const user = await prisma.user.upsert({
      where: { email: u.email },
      update: { emailVerified: true },
      create: {
        email: u.email,
        displayName: u.displayName,
        passwordHash,
        emailVerified: true,
        profile: { create: {} },
      },
    });
    for (const role of u.roles) {
      await prisma.userRole.upsert({
        where: { userId_roleId: { userId: user.id, roleId: roleId(role) } },
        update: {},
        create: { userId: user.id, roleId: roleId(role) },
      });
    }
  }

  const attrs = await prisma.attribute.findMany();
  const attrId = (name: string) => attrs.find((a) => a.name === name)!.id;
  const react = await prisma.tag.upsert({ where: { name: "react" }, update: {}, create: { name: "react" } });
  const node = await prisma.tag.upsert({ where: { name: "node" }, update: {}, create: { name: "node" } });
  const typescript = await prisma.tag.upsert({ where: { name: "typescript" }, update: {}, create: { name: "typescript" } });

  await prisma.position.upsert({
    where: { id: "00000000-0000-0000-0000-000000000001" },
    update: {},
    create: {
      id: "00000000-0000-0000-0000-000000000001",
      title: "Junior React Developer",
      shortDescription: "Build responsive UI using React and TypeScript.",
      company: "DemoSoft",
      level: "Junior",
      accessType: "PUBLIC",
      maxProjects: 2,
      attributes: {
        create: [
          { attributeId: attrId("First Name"), required: true, sortOrder: 1 },
          { attributeId: attrId("Last Name"), required: true, sortOrder: 2 },
          { attributeId: attrId("Location"), required: true, sortOrder: 3 },
          { attributeId: attrId("Professional Summary"), required: true, sortOrder: 4 },
          { attributeId: attrId("React Experience"), required: true, sortOrder: 5 },
          { attributeId: attrId("GPA"), required: false, sortOrder: 6 },
        ],
      },
      projectTags: { create: [{ tagId: react.id }, { tagId: node.id }, { tagId: typescript.id }] },
    },
  });

  await prisma.position.upsert({
    where: { id: "00000000-0000-0000-0000-000000000002" },
    update: {},
    create: {
      id: "00000000-0000-0000-0000-000000000002",
      title: "Business Analyst",
      shortDescription: "Bridge stakeholders and engineering with clear requirements.",
      company: "Insight Co",
      level: "Middle",
      accessType: "RESTRICTED",
      maxProjects: 3,
      attributes: {
        create: [
          { attributeId: attrId("First Name"), required: true, sortOrder: 1 },
          { attributeId: attrId("Last Name"), required: true, sortOrder: 2 },
          { attributeId: attrId("IELTS Score"), required: true, sortOrder: 3 },
          { attributeId: attrId("GPA"), required: true, sortOrder: 4 },
          { attributeId: attrId("Presentation Skills"), required: true, sortOrder: 5 },
          { attributeId: attrId("Remote Work Availability"), required: false, sortOrder: 6 },
        ],
      },
      accessRules: {
        create: [
          { attributeId: attrId("IELTS Score"), operator: "GREATER_THAN", valueNumber: 7 },
        ],
      },
    },
  });

  console.log("Seed completed.");
}

main()
  .then(async () => prisma.$disconnect())
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
