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
    // Laptops & Computers
    'Dell Latitude 5520 Laptop',
    'HP LaserJet Pro M479fdw Printer',
    'Toyota Forklift 8FD25',
    'Cisco Catalyst Switch 2960-X',
    'Lenovo ThinkPad X1 Carbon Gen 10',
    'Xerox VersaLink C7025 Copier',
    'CAT Telehandler TH514C',
    'Dell OptiPlex 7090 Desktop',
    'Epson EcoTank Pro ET-5850 Printer',
    'Hyster H50FT Forklift',
    'MacBook Pro 16-inch M2 Max',
    'Samsung Galaxy Tab S8 Ultra',
    'Canon imagePRESS C910 Copier',
    'Milwaukee M18 Cordless Drill',
    'Bosch GWS 18V-125 Angle Grinder',
    'DeWalt DCS391D2 Circular Saw',
    'Makita DTD154Z Impact Driver',
    'Festool TS 55 REQ Track Saw',
    'Hilti TE 3000-AVR Rotary Hammer',
    'Ryobi ZRTS2000 Miter Saw',
    'Stanley FATMAX Toolbox Set',
    'HP ProDesk 600 G9 Desktop',
    'Asus ProArt PA147CDV Monitor',
    'Logitech MX Master 3S Mouse',
    'Corsair K95 Platinum Mechanical Keyboard',
    'APC Smart-UPS 1500VA',
    'Netgear MS60 Mesh Router System',
    'Western Digital WD Red 8TB NAS Drive',
    'EVGA 750W Gold Power Supply',
    'Corsair Hydro Series H150i Elite Cooler',
    'Asus ROG STRIX RTX 4090 Graphics Card',
    'Samsung 990 Pro 4TB NVMe SSD',
    'G.Skill Trident Z5 RGB 64GB RAM',
    'NZXT H7 Flow RGB Case',
    'LG 38UP550-W UltraWide Monitor',
    'BenQ PD3200U Professional Monitor',
    'Dell P2723DE 27-inch Monitor',
    'Eaton 5PX 3000VA UPS',
    'Schneider Electric Easy UPS 3M',
    'Tripplite SmartRack Enclosure 42U',
    'Panduit Copper Patch Panel Cat6A',
    'Commscope Cat6A Cabling System',
    'Ubiquiti UniFi 6 Enterprise Access Point',
    'Fortinet FortiGate 100D Firewall',
    'Palo Alto Networks PA-5220 Firewall',
    'Juniper SRX340 Security Gateway',
    'F5 BIG-IP i5600 Load Balancer',
    'Citrix NetScaler VPX',
    'Arista DCS-7050SX3-48C10G Switch',
    'Cumulus Linux Based Switch',
    'Mellanox ConnectX-7 NIC Card',
    'Intel Optane Persistent Memory 100.48GB',
    'AMD EPYC 7513 Processor',
    'Intel Xeon Platinum 8490H Processor',
    'Supermicro X13SEI-TN4R Server',
    'HPE ProLiant DL580 Gen11 Server',
    'Dell PowerEdge R7615 Server',
    'Lenovo ThinkSystem SR645 Server',
    'Huawei TaiShan 5280 ARM Server',
    'Fujitsu PRIMERGY RX2540 M6 Server',
    'IBM Power E1050 Server',
    'Oracle SPARC M8 Server',
    'NetApp AFF A900 Storage System',
    'Pure Storage FlashArray//X NVMe Array',
    'Dell EMC Unity XT Storage',
    'HPE Alletra Storage',
    'Hitachi VSP 5000 Series Storage',
    'Kaminario K2 All-Flash Array',
    'QNAP TVS-h474 NAS 4-Bay',
    'Synology DS3622xs NAS System',
    'Buffalo TeraStation 7120r NAS',
    'Drobo B810N Storage Array',
    'Seagate Exos X18 18TB HDD',
    'WD Red Pro 16TB NAS Drive',
    'Toshiba Enterprise MG11 Series 14TB',
    'Crucial P5 Plus 2TB SSD',
    'Samsung 870 QVO 4TB SSD',
    'Kingston KC3000 2TB NVMe',
    'Intel 670p 2TB QLC SSD',
    'Micron 5210 ION 7.68TB Enterprise SSD',
    'Kioxia XG7 1.6TB Enterprise SSD',
    'SK Hynix Platinum P41 1TB',
    'Transcend StoreJet 25M3 2TB External',
    'LaCie Rugged RAID 4TB External',
    'G-Technology G-DRIVE Pro 8TB External',
    'OWC Mercury Elite Pro 6TB',
    'Samsung T7 Shield 4TB Portable SSD',
    'SanDisk Extreme PRO 4TB Portable SSD',
    'Seagate Barracuda Pro 12TB Desktop',
    'WD Blue 10TB Desktop Drive',
    'Corsair MP600 GS 2TB Gaming SSD',
    'Sabrent Rocket 4 Plus 8TB NVMe',
    'XPG Spectrix S50 Lite 2TB RGB',
    'Patriot Viper Steel 1TB NVMe',
    'PNY XLR8 CS3040 2TB SSD',
    'ADATA XPG SX8200 Pro 2TB',
    'Kingston HyperX Fury 960GB SSD',
    'Crucial MX500 2TB SATA SSD',
    'Samsung 990 EVO 2TB NVMe',
    'Toshiba RC100 500GB NVMe',
    'Seagate SSD FireCuda 530 1TB',
    'WD Black SN850X 2TB Gaming SSD',
    'Gigabyte AORUS NVMe Gen4 2TB',
    'MSI Spatium M570 Frozr 2TB NVMe',
    'ASUS TUF Gaming S11 1TB',
    'Corsair Force MP600 Extreme 4TB',
    'SK Hynix Platinum P42 2TB NVMe',
    'Kioxia EXCERIA 2TB NVMe',
    'Transcend 220S 512GB SSD',
    'Mushkin Enhanced Pilot-E 1TB',
    'Team MP34 1TB NVMe Drive',
    'Goodram IRDM Pro 1TB',
    'JMicron JM7 512GB SSD',
    'Realtek NVMe Controller 256GB',
    'SiS Xabre 400 Graphics Card',
    'Matrox Millennium Graphics Card',
    '3DLabs Wildcat Pro GPU',
    'NVIDIA Quadro RTX 6000 Professional GPU',
    'AMD Radeon Pro W6900X Professional GPU',
    'Intel Arc A770 16GB Discrete GPU',
    'Nvidia GeForce RTX 4090 Gaming GPU',
    'AMD Radeon RX 7900 XTX Gaming GPU',
    'Intel Arc A750 8GB Gaming GPU',
    'Nvidia GeForce RTX 4070 Super GPU',
    'AMD Radeon RX 6800 XT GPU',
    'Nvidia RTX 2080 Ti Graphics Card',
    'AMD Radeon VII Graphics Card',
    'Nvidia Titan RTX Graphics Card',
    'Nvidia GeForce Titan V Graphics Card',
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
    'Samsung',
    'LG',
    'ASUS',
    'Corsair',
    'Nvidia',
    'AMD',
    'Intel',
    'Seagate',
    'Western Digital',
    'Kingston',
    'Crucial',
    'Netgear',
    'Ubiquiti',
  ];

  private SITE_NAMES = [
    'Main Warehouse',
    'Central Office',
    'Production Facility',
  ];

  private PRICE_RANGES: Record<string, { min: number; max: number }> = {
    'IT Equipment': { min: 200, max: 5000 },
    'Office Equipment': { min: 300, max: 8000 },
    'Heavy Machinery': { min: 5000, max: 50000 },
    'Network Devices': { min: 500, max: 15000 },
    Furniture: { min: 100, max: 2000 },
    Vehicles: { min: 10000, max: 80000 },
    'Power Tools': { min: 100, max: 1500 },
    'Hand Tools': { min: 20, max: 500 },
    'Safety Equipment': { min: 50, max: 2000 },
    'HVAC Systems': { min: 2000, max: 25000 },
    Lighting: { min: 50, max: 1000 },
    'Security Systems': { min: 1000, max: 10000 },
  };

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

      // Create Site Members - only use authenticated user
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

      // Seed 50 Assets per site (150 total across 3 sites) - SPREAD DATES ACROSS 90 DAYS
      const assetCount = 50;
      const assets: Asset[] = [];

      for (let j = 0; j < assetCount; j++) {
        // Spread asset creation dates over past 90 days
        const daysAgo = Math.floor((j / assetCount) * 90);
        const createdAtDate = new Date();
        createdAtDate.setDate(createdAtDate.getDate() - daysAgo);

        // Get a category for this asset to determine price range
        const category = categories[j % categories.length];
        const priceRange: { min: number; max: number } = this.PRICE_RANGES[
          category.name
        ] ?? { min: 500, max: 10000 };

        // Calculate realistic prices based on category
        const purchaseCost = this.randomBetween(priceRange.min, priceRange.max);
        const currentValue = purchaseCost * (0.6 + Math.random() * 0.35); // 60-95% of purchase price

        const asset = this.assetRepo.create({
          name: this.ASSET_NAMES[j % this.ASSET_NAMES.length],
          assetTagId: `ASSET-${savedSite.id}-${String(j + 1).padStart(5, '0')}`,
          description: `${category.name} - Asset in operational condition`,
          purchaseDate: this.randomDate(-730, -60),
          purchaseCost: Math.round(purchaseCost * 100) / 100,
          currentValue: Math.round(currentValue * 100) / 100,
          brand: this.BRANDS[Math.floor(Math.random() * this.BRANDS.length)],
          model: `Model-${String(Math.floor(Math.random() * 5000)).padStart(4, '0')}`,
          serialNumber: `SN-${Date.now()}-${j}-${String(Math.random()).slice(2, 8)}`,
          warrantyExpiry: this.randomDate(30, 1095),
          lastMaintenanceDate: this.randomDate(-90, -5),
          nextMaintenanceDate: this.randomDate(5, 180),
          maintenanceScheduleFrequency: this.randomEnum(
            MaintenanceScheduleFrequency,
          ),
          maintenanceUpToDate: Math.random() > 0.25,
          failureProbability: Math.floor(Math.random() * 100),
          categoryId: category.id,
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
          assignedToId: user.id,
          maintainedById: user.id,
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

        // 1-3 Documents per asset
        for (let d = 0; d < 1 + Math.floor(Math.random() * 3); d++) {
          const docTypes = [
            'Manual',
            'Warranty',
            'Certificate',
            'Specification',
          ];
          const docType = docTypes[d % docTypes.length];

          await this.docRepo.save({
            assetId: savedAsset.id,
            type: DocumentType.DOCUMENT,
            name: `${docType}-${d + 1}.pdf`,
            url: `https://documents.example.com/${savedAsset.id}/${docType.toLowerCase()}-${d}.pdf`,
            description: `${docType} documentation for ${savedAsset.name}`,
            mimeType: 'application/pdf',
            fileSize: Math.floor(Math.random() * 10000000) + 500000,
            uploadedBy: user.id,
          });
          summary.documents++;
        }

        // 2-4 Updates per asset
        const updateMessages = [
          'Initial setup completed. Asset is operational.',
          'Scheduled maintenance performed successfully.',
          'Minor repairs completed. Asset functioning normally.',
          'Software updated to latest version.',
          'Hardware inspection completed with no issues found.',
          'Calibration performed and verified.',
          'Battery replaced due to degradation.',
          'Preventive maintenance completed ahead of schedule.',
        ];

        for (let u = 0; u < 2 + Math.floor(Math.random() * 3); u++) {
          await this.updateRepo.save({
            assetId: savedAsset.id,
            content:
              updateMessages[Math.floor(Math.random() * updateMessages.length)],
            createdBy: user.id,
          });
          summary.updates++;
        }
      }

      // Seed 8-15 Issues per site
      const issueNames = [
        'Overheating detected',
        'Battery degradation',
        'Screen flickering intermittently',
        'Network connectivity issues',
        'Software crashes on startup',
        'Physical damage to casing',
        'Loud noise during operation',
        'Performance degradation',
        'Memory leak detected',
        'Power cycling issues',
      ];

      for (let j = 0; j < 8 + Math.floor(Math.random() * 8); j++) {
        const asset = assets[Math.floor(Math.random() * assets.length)];

        await this.issueRepo.save({
          assetId: asset.id,
          name: issueNames[j % issueNames.length],
          description: 'Issue reported by operator during routine inspection',
          reportedDate: this.randomDate(-30, 0),
          status: this.randomEnum(IssueStatus),
          reportedBy: user.id,
          createdBy: user.id,
          maintainedBy: user.id,
        });
        summary.issues++;
      }

      // Seed 15-25 Tasks per site
      const taskNames = [
        'Monthly Inspection',
        'Replace Battery',
        'Software Update',
        'Clean Filters',
        'Calibration Check',
        'Oil Change',
        'Safety Review',
        'Performance Testing',
        'Firmware Upgrade',
        'Preventive Maintenance',
      ];

      for (let j = 0; j < 15 + Math.floor(Math.random() * 11); j++) {
        const asset = assets[Math.floor(Math.random() * assets.length)];

        await this.taskRepo.save({
          siteId: savedSite.id,
          assetId: asset.id,
          name: taskNames[j % taskNames.length],
          description: `Scheduled maintenance task for ${asset.name}`,
          assignedToId: user.id,
          status: this.randomEnum(TaskStatus),
          priority: this.randomEnum(TaskPriority),
          dueDate: this.randomDate(-10, 60),
          sourceType: TaskSourceType.MAINTENANCE_SCHEDULE,
          createdBy: user.id,
        });
        summary.tasks++;
      }

      // Seed 5 Notes per site
      for (let j = 0; j < 5; j++) {
        await this.noteRepo.save({
          userId: user.id,
          siteId: savedSite.id,
          title: `${this.SITE_NAMES[i - 1]} - Note ${j + 1}`,
          content: `Important note about ${this.SITE_NAMES[i - 1]} operations and asset management procedures.`,
          createdBy: user.id,
        });
        summary.notes++;
      }

      // Seed 8 Activity Logs per site
      const activityTypes = [
        PersonActivityType.ASSET_ASSIGNED,
        PersonActivityType.TASK_COMPLETED,
        PersonActivityType.LOGIN,
      ];

      for (let j = 0; j < 8; j++) {
        await this.activityRepo.save({
          userId: user.id,
          siteId: savedSite.id,
          actionType: activityTypes[j % activityTypes.length],
          description: `Activity log entry ${j + 1} - ${this.SITE_NAMES[i - 1]}`,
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

  private randomBetween(min: number, max: number): number {
    return min + Math.random() * (max - min);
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
