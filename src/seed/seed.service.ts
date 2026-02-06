import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../auth/entities/user.entity';
import { Organization } from '../organization/entities/organization.entity';
import { Site } from '../organization/entities/site.entity';
import {
  SiteMember,
  SiteMemberRole,
  InvitationStatus,
} from '../organization/entities/site-member.entity';
import {
  Asset,
  MaintenanceScheduleFrequency,
} from '../asset/entities/asset.entity';
import { AssetIssue, IssueStatus } from '../asset/entities/asset-issue.entity';
import {
  Task,
  TaskStatus,
  TaskPriority,
  TaskSourceType,
} from '../people/entities/task.entity';
import {
  AssetDocument,
  DocumentType,
} from '../asset/entities/asset-document.entity';
import { AssetUpdate } from '../asset/entities/asset-update.entity';
import {
  AssetAuditLog,
  AuditActionType,
} from '../asset/entities/asset-audit-log.entity';
import { PersonNote } from '../people/entities/person-note.entity';
import {
  PersonActivityLog,
  PersonActivityType,
} from '../people/entities/person-activity-log.entity';
import { Category } from '../global-attributes/entities/category.entity';
import { Location } from '../global-attributes/entities/location.entity';
import { Department } from '../global-attributes/entities/department.entity';
import { HealthStatus } from '../global-attributes/entities/health-status.entity';
import { ComplianceStatus } from '../global-attributes/entities/compliance-status.entity';
import { AssetState } from '../global-attributes/entities/asset-state.entity';
import { Criticality } from '../global-attributes/entities/criticality.entity';
import { DefaultAttributesSeeder } from '../global-attributes/services/default-attributes.seeder';

@Injectable()
export class SeedService {
  constructor(
    @InjectRepository(User) private userRepo: Repository<User>,
    @InjectRepository(Organization) private orgRepo: Repository<Organization>,
    @InjectRepository(Site) private siteRepo: Repository<Site>,
    @InjectRepository(SiteMember)
    private siteMemberRepo: Repository<SiteMember>,
    @InjectRepository(Asset) private assetRepo: Repository<Asset>,
    @InjectRepository(AssetIssue) private issueRepo: Repository<AssetIssue>,
    @InjectRepository(Task) private taskRepo: Repository<Task>,
    @InjectRepository(AssetDocument) private docRepo: Repository<AssetDocument>,
    @InjectRepository(AssetUpdate) private updateRepo: Repository<AssetUpdate>,
    @InjectRepository(AssetAuditLog)
    private auditRepo: Repository<AssetAuditLog>,
    @InjectRepository(PersonNote) private noteRepo: Repository<PersonNote>,
    @InjectRepository(PersonActivityLog)
    private activityRepo: Repository<PersonActivityLog>,
    @InjectRepository(Category) private categoryRepo: Repository<Category>,
    @InjectRepository(Location) private locationRepo: Repository<Location>,
    @InjectRepository(Department) private deptRepo: Repository<Department>,
    @InjectRepository(HealthStatus)
    private healthRepo: Repository<HealthStatus>,
    @InjectRepository(ComplianceStatus)
    private complianceRepo: Repository<ComplianceStatus>,
    @InjectRepository(AssetState) private stateRepo: Repository<AssetState>,
    @InjectRepository(Criticality)
    private criticalityRepo: Repository<Criticality>,
    private defaultSeeder: DefaultAttributesSeeder,
  ) {}

  private ASSET_NAMES = [
    'Dell Latitude 5520 Laptop',
    'HP LaserJet Pro Printer',
    'Toyota Forklift 8FD25',
    'Cisco Catalyst Switch 2960',
    'Lenovo ThinkPad X1 Carbon',
    'Xerox VersaLink Copier',
    'CAT Telehandler TH514C',
    'Dell OptiPlex 7090 Desktop',
    'Epson EcoTank Printer',
    'Hyster Pallet Jack W40Z',
    'MacBook Pro 16-inch',
    'Samsung Galaxy Tablet',
    'Canon ImageRunner Copier',
    'Milwaukee Cordless Drill',
    'Bosch Angle Grinder',
    'DeWalt Circular Saw',
    'Makita Impact Driver',
    'Festool Track Saw',
    'Hilti Rotary Hammer',
    'Ryobi Miter Saw',
    'Stanley Toolbox Set',
  ];

  private CATEGORIES = [
    'IT Equipment',
    'Office Equipment',
    'Heavy Machinery',
    'Network Devices',
    'Furniture',
    'Vehicles',
    'Power Tools',
    'Hand Tools',
    'Safety Equipment',
    'HVAC Systems',
    'Lighting',
    'Security Systems',
  ];

  private LOCATIONS = [
    'Warehouse A',
    'Warehouse B',
    'Office Floor 1',
    'Office Floor 2',
    'Production Area',
    'Loading Dock',
    'Storage Room',
    'Server Room',
    'Conference Room',
    'Maintenance Workshop',
  ];

  private DEPARTMENTS = [
    'IT Department',
    'Maintenance',
    'Operations',
    'Finance',
    'HR',
    'Production',
    'Logistics',
    'Quality Assurance',
  ];

  private BRANDS = [
    'Dell',
    'HP',
    'Lenovo',
    'Toyota',
    'CAT',
    'Cisco',
    'Canon',
    'Epson',
    'Xerox',
    'Milwaukee',
    'Bosch',
    'DeWalt',
    'Makita',
  ];

  private SITE_NAMES = [
    'Main Warehouse',
    'Central Office',
    'Production Facility',
  ];

  private DEMO_PEOPLE_NAMES = [
    'John Smith',
    'Jane Doe',
    'Michael Johnson',
    'Sarah Williams',
    'David Brown',
    'Emma Davis',
    'James Wilson',
    'Olivia Martinez',
  ];

  private SITE_MEMBER_ROLES = [
    SiteMemberRole.SITE_ADMIN,
    SiteMemberRole.ASSET_OPERATOR,
    SiteMemberRole.GENERAL_USER,
  ];

  async seedDemoData(email: string) {
    const user = await this.userRepo.findOne({ where: { email } });
    if (!user) throw new NotFoundException('User not found');

    const org = await this.orgRepo.findOne({ where: { createdBy: user.id } });
    if (!org)
      throw new NotFoundException('Organization not found for this user');

    const summary = {
      sites: 0,
      siteMembers: 0,
      categories: 0,
      locations: 0,
      departments: 0,
      assets: 0,
      issues: 0,
      tasks: 0,
      documents: 0,
      updates: 0,
      auditLogs: 0,
      notes: 0,
      activityLogs: 0,
    };

    // Create 2-3 sites
    for (let i = 1; i <= 3; i++) {
      const site = this.siteRepo.create({
        name: this.SITE_NAMES[i - 1],
        systemCode: `SITE-${i}-${Date.now()}`,
        organizationId: org.id,
        country: 'Nigeria',
        state: 'Lagos',
        city: 'Lagos',
        street: `${i} Industrial Street`,
        postalCode: `10000${i}`,
        iconColor: ['#3B82F6', '#10B981', '#F59E0B'][i - 1],
      });
      const savedSite = await this.siteRepo.save(site);
      summary.sites++;

      // Seed default attributes
      await this.defaultSeeder.seedAllDefaults(savedSite.id, org.id, user.id);

      // Create Site Members (People for this site)
      const siteMembers: SiteMember[] = [];

      // Add the main user as a site member with SITE_ADMIN role
      const mainSiteMember = this.siteMemberRepo.create({
        userId: user.id,
        siteId: savedSite.id,
        email: user.email,
        role: SiteMemberRole.SITE_ADMIN,
        status: InvitationStatus.ACTIVE,
        dateJoined: new Date(),
      });
      siteMembers.push(await this.siteMemberRepo.save(mainSiteMember));
      summary.siteMembers++;

      // Add demo people as site members (3-5 additional people per site)
      // These will have userId = null since they're not actual users
      const additionalPeopleCount = 3 + Math.floor(Math.random() * 3);
      for (let p = 0; p < additionalPeopleCount; p++) {
        const personName =
          this.DEMO_PEOPLE_NAMES[p % this.DEMO_PEOPLE_NAMES.length];
        const randomRole =
          this.SITE_MEMBER_ROLES[
            Math.floor(Math.random() * this.SITE_MEMBER_ROLES.length)
          ];

        const siteMember = this.siteMemberRepo.create({
          userId: null, // Demo person not linked to actual user
          siteId: savedSite.id,
          email: `${personName.toLowerCase().replace(' ', '.')}@demo.example.com`,
          role: randomRole,
          status: InvitationStatus.ACTIVE,
          dateJoined: new Date(),
        });

        const savedMember = await this.siteMemberRepo.save(siteMember);
        siteMembers.push(savedMember);
        summary.siteMembers++;
      }

      // Seed Categories
      const categories: Category[] = [];
      for (let j = 0; j < 12; j++) {
        const cat = this.categoryRepo.create({
          name: this.CATEGORIES[j % this.CATEGORIES.length],
          systemCode: `CAT-${savedSite.id}-${j + 1}`,
          siteId: savedSite.id,
          organizationId: org.id,
          createdBy: user.id,
        });
        categories.push(await this.categoryRepo.save(cat));
        summary.categories++;
      }

      // Seed Locations
      const locations: Location[] = [];
      for (let j = 0; j < 10; j++) {
        const loc = this.locationRepo.create({
          name: this.LOCATIONS[j % this.LOCATIONS.length],
          systemCode: `LOC-${savedSite.id}-${j + 1}`,
          siteId: savedSite.id,
          organizationId: org.id,
          createdBy: user.id,
        });
        locations.push(await this.locationRepo.save(loc));
        summary.locations++;
      }

      // Seed Departments
      const departments: Department[] = [];
      for (let j = 0; j < 8; j++) {
        const dept = this.deptRepo.create({
          name: this.DEPARTMENTS[j % this.DEPARTMENTS.length],
          systemCode: `DEPT-${savedSite.id}-${j + 1}`,
          siteId: savedSite.id,
          organizationId: org.id,
          createdBy: user.id,
        });
        departments.push(await this.deptRepo.save(dept));
        summary.departments++;
      }

      // Get seeded attributes
      const healthStatuses = await this.healthRepo.find({
        where: { siteId: savedSite.id },
      });
      const complianceStatuses = await this.complianceRepo.find({
        where: { siteId: savedSite.id },
      });
      const assetStates = await this.stateRepo.find({
        where: { siteId: savedSite.id },
      });
      const criticalities = await this.criticalityRepo.find({
        where: { siteId: savedSite.id },
      });

      // Seed 15-25 Assets - SPREAD DATES ACROSS 30 DAYS FOR INSIGHT GRAPHS
      const assetCount = 15 + Math.floor(Math.random() * 11);
      const assets: Asset[] = [];
      for (let j = 0; j < assetCount; j++) {
        // Spread asset creation dates over past 30 days
        const daysAgo = Math.floor((j / assetCount) * 30);
        const createdAtDate = new Date();
        createdAtDate.setDate(createdAtDate.getDate() - daysAgo);

        // Randomly assign to a site member
        const assignedMember =
          siteMembers[Math.floor(Math.random() * siteMembers.length)];
        const maintainedMember =
          siteMembers[Math.floor(Math.random() * siteMembers.length)];

        const asset = this.assetRepo.create({
          name: this.ASSET_NAMES[j % this.ASSET_NAMES.length],
          assetTagId: `ASSET-${savedSite.id}-${String(j + 1).padStart(4, '0')}`,
          description: `Asset in good operational condition`,
          purchaseDate: this.randomDate(-365, -30),
          purchaseCost: 1000 + Math.random() * 9000,
          currentValue: 500 + Math.random() * 8000,
          brand: this.BRANDS[Math.floor(Math.random() * this.BRANDS.length)],
          model: `Model-${Math.floor(Math.random() * 1000)}`,
          serialNumber: `SN-${Date.now()}-${j}`,
          warrantyExpiry: this.randomDate(30, 730),
          lastMaintenanceDate: this.randomDate(-60, -5),
          nextMaintenanceDate: this.randomDate(5, 90),
          maintenanceScheduleFrequency: this.randomEnum(
            MaintenanceScheduleFrequency,
          ),
          maintenanceUpToDate: Math.random() > 0.3,
          failureProbability: Math.floor(Math.random() * 100),
          categoryId:
            categories[Math.floor(Math.random() * categories.length)].id,
          locationId:
            locations[Math.floor(Math.random() * locations.length)].id,
          departmentId:
            departments[Math.floor(Math.random() * departments.length)].id,
          healthStatusId:
            healthStatuses[Math.floor(Math.random() * healthStatuses.length)]
              .id,
          complianceStatusId:
            complianceStatuses[
              Math.floor(Math.random() * complianceStatuses.length)
            ].id,
          assetStateId:
            assetStates[Math.floor(Math.random() * assetStates.length)].id,
          criticalityId:
            criticalities[Math.floor(Math.random() * criticalities.length)].id,
          assignedToId: assignedMember.userId, // Can be null for demo people
          maintainedById: maintainedMember.userId, // Can be null for demo people
          siteId: savedSite.id,
          organizationId: org.id,
          createdBy: user.id,
        });

        const savedAsset = await this.assetRepo.save(asset);

        // Update createdAt to spread dates for insight graphs
        await this.assetRepo
          .createQueryBuilder()
          .update(Asset)
          .set({ createdAt: createdAtDate })
          .where('id = :id', { id: savedAsset.id })
          .execute();

        assets.push(savedAsset);
        summary.assets++;

        // Audit log with spread date
        await this.auditRepo.save({
          assetId: savedAsset.id,
          actionType: AuditActionType.ASSET_CREATED,
          description: 'Asset created via demo seeder',
          performedBy: user.id,
        });
        summary.auditLogs++;

        // 1-2 Documents
        for (let d = 0; d < 1 + Math.floor(Math.random() * 2); d++) {
          await this.docRepo.save({
            assetId: savedAsset.id,
            type: DocumentType.DOCUMENT,
            name: `Manual-${d + 1}.pdf`,
            url: `https://example.com/docs/manual-${savedAsset.id}-${d}.pdf`,
            description: 'User manual',
            mimeType: 'application/pdf',
            fileSize: Math.floor(Math.random() * 5000000),
            uploadedBy: user.id,
          });
          summary.documents++;
        }

        // 1 Update
        await this.updateRepo.save({
          assetId: savedAsset.id,
          content: 'Initial setup completed. Asset is operational.',
          createdBy: user.id,
        });
        summary.updates++;
      }

      // Seed 4-6 Issues
      for (let j = 0; j < 4 + Math.floor(Math.random() * 3); j++) {
        const asset = assets[Math.floor(Math.random() * assets.length)];
        const reportedMember =
          siteMembers[Math.floor(Math.random() * siteMembers.length)];
        const maintainedMember =
          siteMembers[Math.floor(Math.random() * siteMembers.length)];

        await this.issueRepo.save({
          assetId: asset.id,
          name: `Issue: ${['Overheating', 'Battery failure', 'Screen flickering', 'Network disconnect', 'Software crash'][j % 5]}`,
          description: 'Reported by operator during routine check',
          reportedDate: this.randomDate(-30, 0),
          status: this.randomEnum(IssueStatus),
          reportedBy: reportedMember.userId || user.id,
          createdBy: user.id,
          maintainedBy: maintainedMember.userId || null,
        });
        summary.issues++;
      }

      // Seed 8-12 Tasks
      for (let j = 0; j < 8 + Math.floor(Math.random() * 5); j++) {
        const asset = assets[Math.floor(Math.random() * assets.length)];
        const assignedMember =
          siteMembers[Math.floor(Math.random() * siteMembers.length)];

        await this.taskRepo.save({
          siteId: savedSite.id,
          assetId: asset.id,
          name: `Task: ${['Monthly Inspection', 'Replace Battery', 'Software Update', 'Clean Filters', 'Calibration Check'][j % 5]}`,
          description: 'Scheduled maintenance task',
          assignedToId: assignedMember.userId || user.id,
          status: this.randomEnum(TaskStatus),
          priority: this.randomEnum(TaskPriority),
          dueDate: this.randomDate(-10, 30),
          sourceType: TaskSourceType.MAINTENANCE_SCHEDULE,
          createdBy: user.id,
        });
        summary.tasks++;
      }

      // Seed 2 Notes
      for (let j = 0; j < 2; j++) {
        await this.noteRepo.save({
          userId: user.id,
          siteId: savedSite.id,
          title: `Note ${j + 1} - ${this.SITE_NAMES[i - 1]}`,
          content: 'This is a demo note created for testing purposes.',
          createdBy: user.id,
        });
        summary.notes++;
      }

      // Seed 3 Activity Logs
      for (let j = 0; j < 3; j++) {
        await this.activityRepo.save({
          userId: user.id,
          siteId: savedSite.id,
          actionType: [
            PersonActivityType.ASSET_ASSIGNED,
            PersonActivityType.TASK_COMPLETED,
            PersonActivityType.LOGIN,
          ][j],
          description: `Activity log ${j + 1}`,
          performedBy: user.id,
        });
        summary.activityLogs++;
      }
    }

    return { message: 'Demo data seeded successfully', summary };
  }

  private randomDate(minDays: number, maxDays: number): Date {
    const date = new Date();
    const days = minDays + Math.random() * (maxDays - minDays);
    date.setDate(date.getDate() + days);
    return date;
  }

  private randomEnum<T extends Record<string, string | number>>(
    enumObj: T,
  ): T[keyof T] {
    const values = Object.values(enumObj).filter(
      (val) => typeof val === 'string',
    ) as T[keyof T][];
    return values[Math.floor(Math.random() * values.length)];
  }
}
