import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { randomUUID } from 'crypto';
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
import { CacheService } from '../cache/cache.service';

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
    private cacheService: CacheService,
    private dataSource: DataSource,
  ) {}

  private ASSET_NAMES = [
    'Dell Latitude 5520 Laptop',
    'HP Elitebook 850 G9 Laptop',
    'Lenovo ThinkPad X1 Carbon Gen 10',
    'MacBook Pro 16-inch M2 Max',
    'ASUS VivoBook 15 Laptop',
    'Acer Aspire 5 Laptop',
    'Dell OptiPlex 7090 Desktop',
    'HP ProDesk 600 G9 Desktop',
    'Lenovo ThinkCentre M90',
    'ASUS ExpertCenter D7 Tower',
    'Apple Mac Mini M2',
    'Microsoft Surface Laptop Pro',
    'Samsung Galaxy Book Pro Laptop',
    'Razer Book 13 Ultrabook',
    'LG Gram 16 Laptop',
    'Asus ROG Zephyrus G14 Gaming Laptop',
    'Gigabyte AERO 15 OLED Laptop',
    'MSI Stealth 15M Laptop',
    'Alienware m15 R7 Gaming Laptop',
    'ViewSonic VPC2756 All-in-One',
    'BenQ SW240 Professional Display PC',
    'HP LaserJet Pro M479fdw Printer',
    'Canon imagePRESS C910 Copier',
    'Xerox VersaLink C7025 Copier',
    'Ricoh MP C3004 Copier',
    'Konica Minolta bizhub 554 Copier',
    'Sharp MX-6071 Copier',
    'Epson EcoTank Pro ET-5850 Printer',
    'Brother MFC-L8690CDW Printer',
    'Lexmark MS823 Printer',
    'OKI MC853 Color Printer',
    'Kyocera ECOSYS M8130CIDN Printer',
    'Toshiba e-STUDIO 2820C Copier',
    'Muratec MFX-C2680 Copier',
    'Develop ineo+ 3100P Copier',
    'Sindoh D320 Copier',
    'Fujifilm ApeosPort-VII C7776 Copier',
    'Canon imageRUNNER ADVANCE C5500 Series',
    'Ricoh Pro 8200S',
    'Savin Pro 8230 Copier',
    'Lanier Pro 8200S',
    'Gestetner Pro C5500 Copier',
    'Cisco Catalyst Switch 2960-X',
    'Juniper EX2200 Switch',
    'Arista DCS-7050SX3-48C10G Switch',
    'Mellanox SwitchX-2 Switch',
    'HPE Arista 7050X3 Switch',
    'Cumulus Linux Based Switch',
    'Ubiquiti UniFi 6 Enterprise Access Point',
    'Cisco Aironet 9120AX Access Point',
    'Ruckus Wireless ZoneFlex',
    'Fortinet FortiGate 100D Firewall',
    'Palo Alto Networks PA-5220 Firewall',
    'Juniper SRX340 Gateway',
    'CheckPoint 5100 Appliance',
    'Barracuda CloudGen Firewall',
    'Sophos SG 430 Firewall',
    'Netgate pfSense Appliance',
    'WatchGuard Firebox M5600',
    'SonicWall NSa 5700',
    'Huawei USG6000 Firewall',
    'Fortinet FortiGate 4000D Firewall',
    'Palo Alto PA-7050X Series',
    'NetApp AFF A900 Storage System',
    'Pure Storage FlashArray//X NVMe Array',
    'Dell EMC Unity XT Storage',
    'HPE Alletra Storage',
    'Hitachi VSP 5000 Series Storage',
    'Kaminario K2 Array',
    'QNAP TVS-h474 NAS 4-Bay',
    'Synology DS3622xs NAS System',
    'Buffalo TeraStation 7120r NAS',
    'Drobo B810N Storage Array',
    'Western Digital WD Red 8TB NAS Drive',
    'Seagate Exos X18 18TB HDD',
    'Toshiba Enterprise MG11 Series 14TB',
    'Supermicro X13SEI-TN4R Server',
    'HPE ProLiant DL580 Gen11',
    'Dell PowerEdge R7615 Server',
    'Lenovo ThinkSystem SR645 Server',
    'IBM Power E1050 Server',
    'Oracle SPARC M8 Server',
    'Huawei TaiShan 5280 ARM Server',
    'Fujitsu PRIMERGY RX2540 M6 Server',
    'Samsung 990 Pro 4TB NVMe SSD',
    'Crucial P5 Plus 2TB SSD',
    'Kingston KC3000 2TB NVMe',
    'Intel 670p 2TB QLC SSD',
    'Micron 5210 ION 7.68TB Enterprise SSD',
    'Kioxia XG7 1.6TB SSD',
    'SK Hynix Platinum P41 1TB',
    'WD Black SN850X 2TB Gaming SSD',
    'Corsair MP600 GS 2TB SSD',
    'Sabrent Rocket 4 Plus 8TB NVMe',
    'XPG Spectrix S50 Lite 2TB RGB SSD',
    'Patriot Viper Steel 1TB',
    'PNY XLR8 CS3040 2TB SSD',
    'ADATA XPG SX8200 Pro 2TB',
    'Kingston HyperX Fury 960GB SSD',
    'Crucial MX500 2TB SATA SSD',
    'Samsung 870 QVO 4TB SSD',
    'Toshiba RC100 500GB NVMe',
    'Seagate SSD FireCuda 530 1TB',
    'Gigabyte AORUS NVMe Gen4 2TB',
    'MSI Spatium M570 Frozr 2TB',
    'NVIDIA Quadro RTX 6000 Professional GPU',
    'AMD Radeon Pro W6900X Professional GPU',
    'Intel Arc A770 16GB Discrete GPU',
    'Nvidia GeForce RTX 4090 Gaming GPU',
    'AMD Radeon RX 7900 XTX',
    'Intel Arc A750 8GB Gaming GPU',
    'Nvidia GeForce RTX 4070 Super GPU',
    'AMD Radeon RX 6800 XT',
    'Nvidia RTX 2080 Ti Graphics Card',
    'AMD Radeon VII Graphics Card',
    'Nvidia Titan RTX Card',
    'Nvidia GeForce Titan V Card',
    'AMD EPYC 7513 Processor',
    'Intel Xeon Platinum 8490H',
    'AMD Ryzen Threadripper PRO 5995WX',
    'Intel Core i9-13900KS',
    'AMD Ryzen 9 7950X3D',
    'Intel Xeon W9-3595X',
    'AMD EPYC 9004 Series',
    'Intel Xeon Scalable Processor',
    'LG 38UP550-W UltraWide Monitor',
    'BenQ PD3200U Professional Monitor',
    'Dell P2723DE 27-inch Monitor',
    'ASUS ProArt PA147CDV Monitor',
    'ViewSonic ColorPro VP2468a Monitor',
    'Eizo ColorNavigator Monitor',
    'Samsung M7 Smart Monitor 32-inch',
    'LG DualUp 28MQ850 Monitor',
    'Dell UltraSharp U2723DE',
    'HP Z24f G3 Professional Monitor',
    'BenQ SW240 Professional Monitor',
    'ASUS PA308QV Monitor',
    'Logitech MX Master 3S Mouse',
    'Corsair K95 Platinum Mechanical Keyboard',
    'SteelSeries Apex Pro Keyboard',
    'Razer DeathAdder V3 Pro Mouse',
    'Logitech MX Keys Advanced Keyboard',
    'Apple Magic Mouse & Keyboard',
    'Microsoft Surface Precision Mouse',
    'Corsair Dark Core RGB Pro SE Mouse',
    'Roccat Kone XP Air Mouse',
    'APC Smart-UPS 1500VA',
    'Eaton 5PX 3000VA UPS',
    'Schneider Electric Easy UPS 3M',
    'Tripplite SmartRack Enclosure 42U',
    'Vertiv Liebert GXE UPS System',
    'Huawei UPS 5000-A',
    'Corsair Hydro Series H150i Elite Cooler',
    'Noctua NH-D15 Air Cooler',
    'NZXT Kraken X73 RGB Cooler',
    'BeQuiet Dark Rock Pro 4 Cooler',
    'Thermalright Phantom Spirit 120 SE',
    'Scythe Ninja 5 Air Cooler',
    'Milwaukee M18 Cordless Drill',
    'DeWalt DCD777C2 Compact Drill',
    'Bosch GSR 12V-35 Drill',
    'Makita DF333D Cordless Driver-Drill',
    'Hilti TE 3000-AVR Rotary Hammer',
    'Festool TS 55 REQ Track Saw',
    'Bosch GWS 18V-125 Angle Grinder',
    'DeWalt DCS391D2 Circular Saw',
    'Makita DTD154Z Impact Driver',
    'Ryobi ZRTS2000 Miter Saw',
    'Stanley FATMAX Toolbox Set',
    'Snap-on Industrial 272-Piece Tool Set',
    'Proto Industrial Socket Set',
    'Craftsman 450-Piece Tool Set',
    'Mechanics Time Out 1000-Piece Set',
    'Toyota Forklift 8FD25',
    'CAT Telehandler TH514C',
    'Hyster H50FT Forklift',
    'JCB 3CX Backhoe Loader',
    'Komatsu PC200 Excavator',
    'Caterpillar 320 Excavator',
    'Volvo EC480E Excavator',
    'Hitachi ZX670 Excavator',
    'Bobcat T595 Skid Steer Loader',
    'John Deere 310SL Backhoe',
    'Kubota KX080-4 Excavator',
    'Yuchai YC135-8 Excavator',
    'Sany SY215C Excavator',
    'XCMG XE135 Excavator',
    'LiuGong CLG856H Wheel Loader',
    'Shantui SD16 Dozer',
    'XCMG XZ500 Rotary Drilling Rig',
    'Sany SR280RM3 Rotary Drilling Rig',
  ];

  private CATEGORIES = [
    'IT Equipment',
    'Laptops & Desktops',
    'Servers & Storage',
    'Networking Devices',
    'Graphics Processing Units',
    'Solid State Drives',
    'Hard Disk Drives',
    'Memory & RAM',
    'Power Supplies',
    'Cooling Systems',
    'Monitors & Displays',
    'Computer Peripherals',
    'Network Firewalls',
    'Switches & Routers',
    'Wireless Access Points',
    'Data Centers',
    'Cloud Storage Systems',
    'Backup & Disaster Recovery',
    'Virtualization Platforms',
    'Cybersecurity Equipment',
    'Network Security Appliances',
    'UPS Systems',
    'PDU Devices',
    'KVM Switches',
    'Patch Panels',
    'Server Racks',
    'Cable Management Systems',
    'Network Cabling',
    'Fiber Optic Equipment',
    'Telephone Systems',
    'VoIP Equipment',
    'Office Equipment',
    'Printers',
    'Copiers & Multifunctional Devices',
    'Scanners',
    'Fax Machines',
    'Paper Shredders',
    'Binding Equipment',
    'Label Makers',
    'Filing Cabinets',
    'Desk Lamps',
    'Office Furniture',
    'Conference Room Equipment',
    'Projectors',
    'Interactive Displays',
    'Whiteboards',
    'Presentation Equipment',
    'Video Conferencing Systems',
    'Microphones & Speakers',
    'Recording Equipment',
    'Furniture Storage',
    'Cabinets & Lockers',
    'Shelving Systems',
    'Desks & Chairs',
    'Tables & Seating',
    'Ergonomic Equipment',
    'Office Partitions',
    'Floor Mats',
    'Heavy Machinery',
    'Forklifts & Lifting Equipment',
    'Excavators & Loaders',
    'Cranes & Hoists',
    'Compressors',
    'Hydraulic Systems',
    'Pneumatic Tools',
    'Industrial Pumps',
    'Motors & Generators',
    'Transformers',
    'Industrial Boilers',
    'Welding Equipment',
    'Cutting & Grinding Tools',
    'Machining Equipment',
    'CNC Machines',
    'Lathes',
    'Drills & Drill Presses',
    'Presses & Stamping Equipment',
    'Conveyors',
    'Assembly Equipment',
    'Packaging Equipment',
    'Material Handling Systems',
    'Fencing & Barriers',
    'Safety Barriers',
    'Loading Ramps',
    'Pallets & Skids',
    'Storage Racks',
    'Industrial Scales',
    'Test & Measurement Equipment',
    'Pressure Gauges',
    'Temperature Controllers',
    'Power Tools',
    'Hand Tools',
    'Tool Sets',
    'Drill Sets',
    'Socket Sets',
    'Wrench Sets',
    'Screwdriver Sets',
    'Pliers & Cutters',
    'Hammers & Mallets',
    'Levels & Measuring Tools',
    'Tape Measures',
    'Saw Blades',
    'Bits & Chisels',
    'Clamps & Vises',
    'Work Benches',
    'Tool Carts',
    'Workstations',
    'Safety Equipment',
    'Hard Hats & Helmets',
    'Safety Glasses & Face Protection',
    'Respiratory Protection',
    'Hearing Protection',
    'Hand Protection',
    'Foot Protection',
    'Body Protection & Clothing',
    'First Aid Kits',
    'Emergency Equipment',
    'Fire Extinguishers',
    'Fire Suppression Systems',
    'Emergency Lighting',
    'Warning Signs & Signals',
    'Safety Mats',
    'Safety Rails & Guards',
    'Spill Containment',
    'Environmental Monitoring',
    'Air Quality Monitors',
    'Water Testing Equipment',
    'HVAC Systems',
    'Air Conditioning Units',
    'Heating Systems',
    'Ventilation Systems',
    'Ductwork & Dampers',
    'Thermostats & Controls',
    'Air Filters',
    'Humidifiers & Dehumidifiers',
    'Lighting',
    'LED Fixtures',
    'Fluorescent Lights',
    'Exit Signs',
    'Motion Sensors',
    'Occupancy Sensors',
    'Dimmer Controls',
    'Light Bulbs & Tubes',
    'Electrical Distribution',
    'Circuit Breakers',
    'Panels & Boxes',
    'Wiring & Conduit',
    'Power Distribution Units',
    'Surge Protectors',
    'Security Systems',
    'CCTV Cameras',
    'Video Surveillance Systems',
    'NVR/DVR Systems',
    'Access Control Systems',
    'Card Readers & Keypads',
    'Locks & Latches',
    'Intrusion Detection',
    'Door Sensors',
    'Glass Break Detectors',
    'Control Panels',
    'Intercoms & Buzzers',
    'Alarm Systems',
    'Fire Alarm Systems',
    'Emergency Call Stations',
    'Guard Tour Systems',
    'ID Badge Systems',
    'Barrier Gates',
    'Turnstiles',
    'Vehicles',
    'Cars & Sedans',
    'SUVs & Crossovers',
    'Trucks & Vans',
    'Forklifts',
    'Aerial Lifts',
    'Telehandlers',
    'Scissor Lifts',
    'Boom Lifts',
    'Personnel Lifts',
    'Trailers & Cargo Carriers',
    'Fuel Tanks & Dispensers',
    'Vehicle Charging Stations',
    'Fleet Management Systems',
  ];

  private LOCATIONS = [
    'Warehouse A - Floor 1',
    'Warehouse A - Floor 2',
    'Warehouse A - Floor 3',
    'Warehouse B - Floor 1',
    'Warehouse B - Floor 2',
    'Warehouse B - Basement',
    'Warehouse C - Main Hall',
    'Warehouse C - Annex',
    'Cold Storage Area',
    'Climate Controlled Room 1',
    'Climate Controlled Room 2',
    'Hazmat Storage Area',
    'High Rack Storage 1',
    'High Rack Storage 2',
    'High Rack Storage 3',
    'Pallet Racking Area 1',
    'Pallet Racking Area 2',
    'Cantilever Racking Area',
    'Bulk Storage Area',
    'Overflow Storage',
    'Receiving Area',
    'Shipping Area',
    'Staging Area 1',
    'Staging Area 2',
    'Quality Control Area',
    'Inspection Station',
    'Inventory Management Zone',
    'Material Handling Zone',
    'Loading Dock 1',
    'Loading Dock 2',
    'Loading Dock 3',
    'Unloading Area',
    'Cross-Dock Area',
    'Returns Area',
    'Defects Holding Area',
    'Office Floor 1 - West Wing',
    'Office Floor 1 - East Wing',
    'Office Floor 1 - Central',
    'Office Floor 2 - West Wing',
    'Office Floor 2 - East Wing',
    'Office Floor 2 - Central',
    'Office Floor 3 - Executive Suite',
    'Office Floor 3 - Management Area',
    'Main Reception Area',
    'Sub-Reception Area',
    'Conference Room A',
    'Conference Room B',
    'Conference Room C',
    'Meeting Room 1',
    'Meeting Room 2',
    'Board Room',
    'Executive Offices',
    'Senior Management Area',
    'Middle Management Area',
    'Cubicles - Section A',
    'Cubicles - Section B',
    'Cubicles - Section C',
    'Open Plan Area 1',
    'Open Plan Area 2',
    'Breakroom Area 1',
    'Breakroom Area 2',
    'Lounge Area',
    'Production Area - Line 1',
    'Production Area - Line 2',
    'Production Area - Line 3',
    'Production Area - Line 4',
    'Assembly Station 1',
    'Assembly Station 2',
    'Assembly Station 3',
    'Assembly Station 4',
    'Quality Testing Area 1',
    'Quality Testing Area 2',
    'Packaging Area',
    'Sub-Assembly Area',
    'Component Prep Area',
    'Work Cell 1',
    'Work Cell 2',
    'Work Cell 3',
    'Work Cell 4',
    'Finishing Area',
    'Paint Booth 1',
    'Paint Booth 2',
    'Welding Area',
    'Machining Area',
    'Cutting Station',
    'Grinding Station',
    'Inspection Booth',
    'Server Room 1',
    'Server Room 2',
    'Data Center A',
    'Data Center B',
    'Networking Hub',
    'Telecommunications Room',
    'IT Equipment Room',
    'Backup Power Room',
    'UPS Room',
    'Cable Management Room',
    'Patch Panel Room',
    'Network Switch Room',
    'Router Room',
    'Firewall Room',
    'Security Control Room',
    'CCTV Monitor Room',
    'Alarm Control Center',
    'Access Control Room',
    'Power Distribution Center',
    'Electrical Room 1',
    'Electrical Room 2',
    'Maintenance Workshop 1',
    'Maintenance Workshop 2',
    'Maintenance Workshop 3',
    'Tool Storage Room 1',
    'Tool Storage Room 2',
    'Equipment Repair Area',
    'Calibration Lab',
    'Testing Lab',
    'Parts Storage Area',
    'Oil & Lubricant Storage',
    'Chemical Storage Room',
    'Cleaning Supply Room',
    'Janitorial Area',
    'Mechanical Room',
    'HVAC Room 1',
    'HVAC Room 2',
    'Plumbing Room',
    'Electrical Distribution Area',
    'Boiler Room',
    'Pump Room',
    'Emergency Generator Room',
    'Training Room 1',
    'Training Room 2',
    'Demonstration Area',
    'Showroom',
    'Customer Service Area',
    'Call Center Floor',
    'Accounting Department',
    'Finance Department',
    'HR Department',
    'Marketing Department',
    'Research & Development Lab',
    'Design Studio',
    'Innovation Center',
    'Testing Facility',
    'Prototype Workshop',
  ];

  private DEPARTMENTS = [
    'IT Department',
    'Information Technology Support',
    'Network Operations',
    'Systems Administration',
    'Database Administration',
    'Cloud Services Team',
    'Cybersecurity Team',
    'IT Compliance',
    'IT Project Management',
    'IT Training & Development',
    'Maintenance Department',
    'Preventive Maintenance',
    'Corrective Maintenance',
    'Emergency Response Team',
    'Equipment Installation',
    'Equipment Decommissioning',
    'Facilities Management',
    'Facilities Operations',
    'Facilities Planning',
    'Utilities Management',
    'Operations Department',
    'Operations Management',
    'Supply Chain Operations',
    'Distribution Operations',
    'Warehouse Operations',
    'Inventory Management',
    'Procurement Operations',
    'Quality Operations',
    'Safety Operations',
    'Production Department',
    'Production Planning',
    'Production Scheduling',
    'Production Control',
    'Production Supervisors',
    'Manufacturing Engineering',
    'Process Engineering',
    'Quality Engineering',
    'Industrial Engineering',
    'Manufacturing Operations',
    'Assembly Department',
    'Machining Department',
    'Fabrication Department',
    'Testing Department',
    'Quality Control Department',
    'Quality Assurance',
    'Metrology Department',
    'Standards & Compliance',
    'Continuous Improvement',
    'Lean Manufacturing',
    'Six Sigma Team',
    'Production Logistics',
    'Materials Planning',
    'Demand Planning',
    'Master Scheduling',
    'Work Scheduling',
    'Shift Management',
    'Production Analytics',
    'Finance Department',
    'Accounting Department',
    'Accounts Payable',
    'Accounts Receivable',
    'Financial Planning & Analysis',
    'Budgeting & Forecasting',
    'Treasury',
    'Financial Reporting',
    'Internal Audit',
    'Risk Management',
    'Compliance Department',
    'Legal Department',
    'Human Resources Department',
    'Talent Acquisition',
    'Talent Management',
    'Compensation & Benefits',
    'Employee Relations',
    'Training & Development',
    'Organizational Development',
    'Recruitment',
    'Sales Department',
    'Sales Management',
    'Customer Service Department',
    'Customer Support',
    'Customer Success Team',
    'Technical Support Team',
    'Help Desk Support',
    'Call Center',
    'Customer Experience Team',
    'Order Processing',
    'Account Management',
    'Sales Operations',
    'Sales Analytics',
    'Customer Retention Team',
    'Customer Feedback Team',
    'Marketing Department',
    'Digital Marketing',
    'Product Marketing',
    'Brand Management',
    'Communications Department',
    'Public Relations',
    'Content Marketing',
    'Social Media Team',
    'Marketing Analytics',
    'Marketing Operations',
    'Creative Services',
    'Advertising',
    'Trade Shows & Events',
    'Market Research',
    'Customer Intelligence',
    'Research & Development',
    'Innovation Team',
    'Product Development',
    'Engineering Department',
    'Design Department',
    'User Experience Design',
    'Quality Assurance Testing',
    'Systems Architecture',
    'Data Science Team',
    'Business Intelligence',
    'Performance Management',
    'Strategic Planning',
    'Process Improvement',
    'Change Management',
    'Project Management Office',
  ];

  private BRANDS = [
    'Dell',
    'HP',
    'Lenovo',
    'Apple',
    'Microsoft',
    'ASUS',
    'Acer',
    'Samsung',
    'LG',
    'BenQ',
    'ViewSonic',
    'NVIDIA',
    'AMD',
    'Intel',
    'Corsair',
    'Kingston',
    'Crucial',
    'Western Digital',
    'Seagate',
    'Toshiba',
    'Netgear',
    'Cisco',
    'Juniper',
    'Ubiquiti',
    'Fortinet',
    'Palo Alto Networks',
    'CheckPoint',
    'NetApp',
    'Pure Storage',
    'EMC',
    'Hitachi',
    'Kaminario',
    'QNAP',
    'Synology',
    'Buffalo',
    'G-Skill',
    'Patriot',
    'PNY',
    'SanDisk',
    'Transcend',
    'Razer',
    'SteelSeries',
    'Logitech',
    'Caterpillar',
    'Komatsu',
    'Volvo',
    'Hyundai',
    'JCB',
    'Bobcat',
    'Case IH',
    'John Deere',
    'Kubota',
    'Yuchai',
    'Sany',
    'XCMG',
    'LiuGong',
    'Shantui',
    'Liebherr',
    'Tadano',
    'Manitowoc',
    'Grove',
    'Terex',
    'Schwing',
    'Putzmeister',
    'Zoomlion',
    'Scania',
    'MAN',
    'Iveco',
    'Renault Trucks',
    'Daimler Trucks',
    'Mercedes-Benz',
    'Toyota',
    'DeWalt',
    'Makita',
    'Bosch',
    'Milwaukee',
    'Hilti',
    'Festool',
    'Metabo',
    'Ryobi',
    'Craftsman',
    'Black & Decker',
    'Stanley',
    'Snap-on',
    'Proto',
    'Wera',
    'Channellock',
    'Knipex',
    'Irwin',
    'Klein Tools',
    'Wiha',
    'Bahco',
    'Facom',
    'Stahlwille',
    'SK Hand Tools',
    'Hozan',
    'Hazet',
    'Gedore',
    'Eklind',
    'Steelcase',
    'Herman Miller',
    'Haworth',
    'Okamura',
    'Wilkhahn',
    'USM Haller',
    'Vitra',
    'Eames',
    'Knoll',
    'Teknion',
    'Amer Sports',
    'Interstuhl',
    'Sedus',
    'Kinnarps',
    'Narbutas',
    'BM Design',
    'Isku',
    'Gispen',
    'Europlan',
    'NorthWood',
    'Nilfisk',
    'Karcher',
    'Tennant',
    'Windsor',
    'NSS',
    'Sanitaire',
    'EDIC',
    'Mytee',
    'ProTeam',
    'Pacific',
    'Nobles',
    'Bissell',
    'Hoover',
    '3M',
    'Diversey',
    'MSA Safety',
    'Honeywell',
    'Bullard',
    'Lakeland',
    'DuPont',
    'Ansell',
    'Kimberly-Clark',
    'PIP',
    'SPERIAN',
    'Moldex',
    'Gasco',
    'North Safety Products',
    'Smiths Detection',
    'Dräger',
    'Carrier',
    'Trane',
    'York',
    'Daikin',
    'Lennox',
    'Rheem',
    'American Standard',
    'Goodman',
    'Mitsubishi Electric',
    'Fujitsu',
    'Panasonic',
    'General Electric',
    'Emerson',
  ];

  private PRICE_RANGES: Record<string, { min: number; max: number }> = {
    'Laptops & Desktops': { min: 400, max: 3500 },
    'IT Equipment': { min: 200, max: 5000 },
    'Office Equipment': { min: 300, max: 8000 },
    'Heavy Machinery': { min: 5000, max: 150000 },
    'Network Devices': { min: 500, max: 50000 },
    'Servers & Storage': { min: 2000, max: 200000 },
    Furniture: { min: 100, max: 2000 },
    Vehicles: { min: 10000, max: 500000 },
    'Power Tools': { min: 100, max: 1500 },
    'Hand Tools': { min: 20, max: 500 },
    'Safety Equipment': { min: 50, max: 5000 },
    'HVAC Systems': { min: 2000, max: 50000 },
    Lighting: { min: 50, max: 1000 },
    'Security Systems': { min: 1000, max: 50000 },
    'Forklifts & Lifting Equipment': { min: 3000, max: 50000 },
    'Excavators & Loaders': { min: 30000, max: 500000 },
    'Cranes & Hoists': { min: 5000, max: 200000 },
    'CNC Machines': { min: 10000, max: 500000 },
    'Welding Equipment': { min: 500, max: 15000 },
    'Data Centers': { min: 100000, max: 5000000 },
    'Cloud Storage Systems': { min: 50000, max: 500000 },
  };

  async seedDemoData(email: string) {
    const user = await this.userRepo.findOne({ where: { email } });
    if (!user) throw new NotFoundException('User not found');

    const org = await this.orgRepo.findOne({ where: { createdBy: user.id } });
    if (!org)
      throw new NotFoundException('Organization not found for this user');

    // Prevent re-seeding if sites already exist for this organization
    const existingSitesCount = await this.siteRepo.count({
      where: { organizationId: org.id },
    });

    if (existingSitesCount > 0) {
      return {
        message:
          'Seeding skipped: This organization already has data and cannot be re-seeded.',
        summary: null,
      };
    }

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

    const siteConfigs = [
      { name: 'Main Warehouse', color: '#3B82F6' },
      { name: 'Central Office', color: '#10B981' },
      { name: 'Production Facility', color: '#F59E0B' },
    ];

    for (let i = 0; i < siteConfigs.length; i++) {
      const cfg = siteConfigs[i];

      const site = await this.siteRepo.save(
        this.siteRepo.create({
          name: cfg.name,
          systemCode: `SITE-${i + 1}-${Date.now()}`,
          organizationId: org.id,
          country: 'Nigeria',
          state: 'Lagos',
          city: 'Lagos',
          street: `${i + 1} Industrial Street`,
          postalCode: `10000${i + 1}`,
          iconColor: cfg.color,
        }),
      );
      summary.sites++;

      await this.defaultSeeder.seedAllDefaults(site.id, org.id, user.id);

      await this.siteMemberRepo.save(
        this.siteMemberRepo.create({
          userId: user.id,
          siteId: site.id,
          email: user.email,
          role: SiteMemberRole.SITE_ADMIN,
          status: InvitationStatus.ACTIVE,
          dateJoined: new Date(),
        }),
      );
      summary.siteMembers++;
      const existingCats = await this.categoryRepo.find({
        where: { siteId: site.id },
        select: ['name'],
      });
      const existingCatNames = new Set(existingCats.map((c) => c.name));

      const newCatEntities = this.CATEGORIES.filter(
        (name) => !existingCatNames.has(name),
      ).map((name, j) =>
        this.categoryRepo.create({
          name,
          systemCode: `CAT-${site.id}-${j + 1}`,
          siteId: site.id,
          organizationId: org.id,
          createdBy: user.id,
        }),
      );

      const insertedCats =
        newCatEntities.length > 0
          ? await this.categoryRepo.save(newCatEntities, { chunk: 50 })
          : [];
      summary.categories += insertedCats.length;

      const categories = await this.categoryRepo.find({
        where: { siteId: site.id },
      });

      const existingLocs = await this.locationRepo.find({
        where: { siteId: site.id },
        select: ['name'],
      });
      const existingLocNames = new Set(existingLocs.map((l) => l.name));

      const newLocEntities = this.LOCATIONS.filter(
        (name) => !existingLocNames.has(name),
      ).map((name, j) =>
        this.locationRepo.create({
          name,
          systemCode: `LOC-${site.id}-${j + 1}`,
          siteId: site.id,
          organizationId: org.id,
          createdBy: user.id,
        }),
      );

      const insertedLocs =
        newLocEntities.length > 0
          ? await this.locationRepo.save(newLocEntities, { chunk: 50 })
          : [];
      summary.locations += insertedLocs.length;

      const locations = await this.locationRepo.find({
        where: { siteId: site.id },
      });

      const existingDepts = await this.deptRepo.find({
        where: { siteId: site.id },
        select: ['name'],
      });
      const existingDeptNames = new Set(existingDepts.map((d) => d.name));

      const newDeptEntities = this.DEPARTMENTS.filter(
        (name) => !existingDeptNames.has(name),
      ).map((name, j) =>
        this.deptRepo.create({
          name,
          systemCode: `DEPT-${site.id}-${j + 1}`,
          siteId: site.id,
          organizationId: org.id,
          createdBy: user.id,
        }),
      );

      const insertedDepts =
        newDeptEntities.length > 0
          ? await this.deptRepo.save(newDeptEntities, { chunk: 50 })
          : [];
      summary.departments += insertedDepts.length;

      const departments = await this.deptRepo.find({
        where: { siteId: site.id },
      });

      const [healthStatuses, complianceStatuses, assetStates, criticalities] =
        await Promise.all([
          this.healthRepo.find({ where: { siteId: site.id } }),
          this.complianceRepo.find({ where: { siteId: site.id } }),
          this.stateRepo.find({ where: { siteId: site.id } }),
          this.criticalityRepo.find({ where: { siteId: site.id } }),
        ]);
      const assetCount = 150;
      const assetEntities: Asset[] = [];

      const orgInitials = org.name
        .replace(/[^a-zA-Z0-9]/g, '')
        .substring(0, 4)
        .toUpperCase();

      for (let j = 0; j < assetCount; j++) {
        const category = categories[j % categories.length];
        const priceRange: { min: number; max: number } = this.PRICE_RANGES[
          category.name
        ] ?? { min: 500, max: 10000 };

        const purchaseCost = this.randomBetween(priceRange.min, priceRange.max);
        const currentValue = purchaseCost * (0.6 + Math.random() * 0.35);

        assetEntities.push(
          this.assetRepo.create({
            name: this.ASSET_NAMES[j % this.ASSET_NAMES.length],
            assetTagId: `${orgInitials}-${String(j + 1).padStart(4, '0')}`,
            description: `${category.name} - Asset in operational condition`,
            purchaseDate: this.randomDate(-730, -60),
            purchaseCost: Math.round(purchaseCost * 100) / 100,
            currentValue: Math.round(currentValue * 100) / 100,
            brand: this.BRANDS[Math.floor(Math.random() * this.BRANDS.length)],
            model: `Model-${String(Math.floor(Math.random() * 5000)).padStart(4, '0')}`,
            serialNumber: `SN-${randomUUID()}`,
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
              criticalities[Math.floor(Math.random() * criticalities.length)]
                .id,
            assignedToId: user.id,
            maintainedById: user.id,
            siteId: site.id,
            organizationId: org.id,
            createdBy: user.id,
          }),
        );
      }

      const savedAssets = await this.assetRepo.save(assetEntities, {
        chunk: 50,
      });
      summary.assets += savedAssets.length;

      const updates = savedAssets.map((asset, j) => {
        const daysAgo = Math.floor((j / assetCount) * 90);
        const createdAt = new Date();
        createdAt.setDate(createdAt.getDate() - daysAgo);
        return { id: asset.id, createdAt };
      });

      const CHUNK = 50;
      for (let c = 0; c < updates.length; c += CHUNK) {
        const batch = updates.slice(c, c + CHUNK);
        await Promise.all(
          batch.map(({ id, createdAt }) =>
            this.assetRepo
              .createQueryBuilder()
              .update(Asset)
              .set({ createdAt })
              .where('id = :id', { id })
              .execute(),
          ),
        );
      }

      const auditEntities = savedAssets.map((asset) => ({
        assetId: asset.id,
        actionType: AuditActionType.ASSET_CREATED,
        description: 'Asset created via demo seeder',
        performedBy: user.id,
      }));
      await this.auditRepo.save(auditEntities, { chunk: 50 });
      summary.auditLogs += auditEntities.length;

      const docTypes = ['Manual', 'Warranty', 'Certificate', 'Specification'];
      const docEntities: Partial<AssetDocument>[] = [];

      for (const asset of savedAssets) {
        const docCount = 1 + Math.floor(Math.random() * 3);
        for (let d = 0; d < docCount; d++) {
          const docType = docTypes[d % docTypes.length];
          docEntities.push({
            assetId: asset.id,
            type: DocumentType.DOCUMENT,
            name: `${docType}-${d + 1}.pdf`,
            url: `https://documents.example.com/${asset.id}/${docType.toLowerCase()}-${d}.pdf`,
            description: `${docType} documentation for ${asset.name}`,
            mimeType: 'application/pdf',
            fileSize: Math.floor(Math.random() * 10_000_000) + 500_000,
            uploadedBy: user.id,
          });
        }
      }
      await this.docRepo.save(docEntities, { chunk: 100 });
      summary.documents += docEntities.length;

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

      const updateEntities: Partial<AssetUpdate>[] = [];
      for (const asset of savedAssets) {
        const updateCount = 2 + Math.floor(Math.random() * 3);
        for (let u = 0; u < updateCount; u++) {
          updateEntities.push({
            assetId: asset.id,
            content:
              updateMessages[Math.floor(Math.random() * updateMessages.length)],
            createdBy: user.id,
          });
        }
      }
      await this.updateRepo.save(updateEntities, { chunk: 100 });
      summary.updates += updateEntities.length;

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
        'Display calibration drift',
        'Thermal throttling',
        'Fan bearing wear',
        'Hard disk errors detected',
        'Memory errors',
      ];

      const issueCount = 20 + Math.floor(Math.random() * 11);
      const issueEntities = Array.from({ length: issueCount }, (_, j) => ({
        assetId: savedAssets[Math.floor(Math.random() * savedAssets.length)].id,
        name: issueNames[j % issueNames.length],
        description: 'Issue reported by operator during routine inspection',
        reportedDate: this.randomDate(-30, 0),
        status: this.randomEnum(IssueStatus),
        reportedBy: user.id,
        createdBy: user.id,
        maintainedBy: user.id,
      }));
      await this.issueRepo.save(issueEntities, { chunk: 50 });
      summary.issues += issueEntities.length;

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
        'Annual Inspection',
        'Lubrication',
        'Belt Replacement',
        'Bearing Check',
        'Seal Inspection',
      ];

      const taskCount = 30 + Math.floor(Math.random() * 21);
      const taskEntities = Array.from({ length: taskCount }, (_, j) => {
        const asset =
          savedAssets[Math.floor(Math.random() * savedAssets.length)];
        return {
          siteId: site.id,
          assetId: asset.id,
          name: taskNames[j % taskNames.length],
          description: `Scheduled maintenance task for ${asset.name}`,
          assignedToId: user.id,
          status: this.randomEnum(TaskStatus),
          priority: this.randomEnum(TaskPriority),
          dueDate: this.randomDate(-10, 60),
          sourceType: TaskSourceType.MAINTENANCE_SCHEDULE,
          createdBy: user.id,
        };
      });
      await this.taskRepo.save(taskEntities, { chunk: 50 });
      summary.tasks += taskEntities.length;

      const noteEntities = Array.from({ length: 10 }, (_, j) => ({
        userId: user.id,
        siteId: site.id,
        title: `Note ${j + 1}`,
        content: `Important operational note for site management and asset tracking purposes.`,
        createdBy: user.id,
      }));
      await this.noteRepo.save(noteEntities, { chunk: 10 });
      summary.notes += noteEntities.length;

      const activityTypes = [
        PersonActivityType.ASSET_ASSIGNED,
        PersonActivityType.TASK_COMPLETED,
        PersonActivityType.LOGIN,
      ];

      const activityEntities = Array.from({ length: 15 }, (_, j) => ({
        userId: user.id,
        siteId: site.id,
        actionType: activityTypes[j % activityTypes.length],
        description: `Activity log entry ${j + 1}`,
        performedBy: user.id,
      }));
      await this.activityRepo.save(activityEntities, { chunk: 15 });
      summary.activityLogs += activityEntities.length;
    }

    // Clear all cache after seeding to ensure new data shows up everywhere
    try {
      await this.cacheService.flushAll();
    } catch {
      // Don't fail seeding if cache clear fails
    }

    return { message: 'Demo data seeded successfully', summary };
  }

  async updateDemoDataRoles(email: string) {
    const user = await this.userRepo.findOne({ where: { email } });
    if (!user) throw new NotFoundException('User not found');

    const result = await this.siteMemberRepo.update(
      { userId: user.id },
      { role: SiteMemberRole.SUPERADMIN },
    );

    // Clear all cache as role changes might affect dashboard access/visibility
    try {
      await this.cacheService.flushAll();
    } catch {
      // Don't fail role update if cache clear fails
    }

    return {
      message: 'Roles updated to SUPERADMIN successfully',
      affectedRows: result.affected,
    };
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
