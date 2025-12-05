import {
  Injectable,
  ConflictException,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Organization } from '../entities/organization.entity';
import { User } from '../../auth/entities/user.entity';
import { CreateOrganizationDto } from '../dto/create-organization.dto';
import { UpdateOrganizationDto } from '../dto/update-organization.dto';

@Injectable()
export class OrganizationService {
  constructor(
    @InjectRepository(Organization)
    private organizationRepository: Repository<Organization>,
    @InjectRepository(User)
    private userRepository: Repository<User>,
  ) {}

  // Validate slug format (URL-friendly)
  private validateSlug(slug: string): void {
    const slugRegex = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
    if (!slugRegex.test(slug)) {
      throw new BadRequestException(
        'Slug must be lowercase, alphanumeric with hyphens only',
      );
    }

    // Additional validations
    if (slug.length < 3) {
      throw new BadRequestException('Slug must be at least 3 characters long');
    }

    if (slug.length > 50) {
      throw new BadRequestException('Slug must not exceed 50 characters');
    }

    // Check if slug starts or ends with hyphen
    if (slug.startsWith('-') || slug.endsWith('-')) {
      throw new BadRequestException('Slug cannot start or end with a hyphen');
    }

    // Reserved slugs that cannot be used
    const reservedSlugs = [
      'admin',
      'api',
      'auth',
      'login',
      'signup',
      'register',
      'dashboard',
      'settings',
      'profile',
      'organizations',
      'sites',
      'users',
      'members',
      'invitations',
      'upload',
      'www',
      'app',
      'help',
      'support',
      'about',
      'contact',
      'terms',
      'privacy',
      'blog',
      'docs',
      'documentation',
    ];

    if (reservedSlugs.includes(slug)) {
      throw new BadRequestException(
        `Slug "${slug}" is reserved and cannot be used`,
      );
    }
  }

  // Generate slug from name if not provided
  private generateSlug(name: string): string {
    return name
      .toLowerCase()
      .replace(/[^\w\s-]/g, '') // Remove special characters
      .replace(/\s+/g, '-') // Replace spaces with hyphens
      .replace(/-+/g, '-') // Replace multiple hyphens with single hyphen
      .trim();
  }

  // Check if slug is available
  async checkSlugAvailability(slug: string): Promise<boolean> {
    const normalizedSlug = slug.toLowerCase().trim();

    // Validate slug format
    try {
      this.validateSlug(normalizedSlug);
    } catch {
      return false;
    }

    const existingOrg = await this.organizationRepository.findOne({
      where: { slug: normalizedSlug },
    });

    return !existingOrg; // Returns true if available, false if taken
  }

  // Generate unique slug (adds numbers if slug exists)
  private async generateUniqueSlug(baseSlug: string): Promise<string> {
    let slug = baseSlug;
    let counter = 1;

    // Check if base slug is available
    let exists = await this.organizationRepository.findOne({
      where: { slug },
    });

    // If slug exists, append number and increment until unique
    while (exists) {
      slug = `${baseSlug}-${counter}`;
      exists = await this.organizationRepository.findOne({
        where: { slug },
      });
      counter++;
    }

    return slug;
  }

  async createOrganization(
    userId: number,
    createOrgDto: CreateOrganizationDto,
  ) {
    const user = await this.userRepository.findOne({ where: { id: userId } });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    // Normalize and validate slug
    let slug = createOrgDto.slug.toLowerCase().trim();

    // If no slug provided or empty, generate from name
    if (!slug) {
      slug = this.generateSlug(createOrgDto.name);
    }

    // Validate slug format
    this.validateSlug(slug);

    // Check if slug already exists
    const existingOrg = await this.organizationRepository.findOne({
      where: { slug },
    });

    if (existingOrg) {
      throw new ConflictException(
        `Organization slug "${slug}" already exists. Please choose a different slug.`,
      );
    }

    // Create organization
    const organization = this.organizationRepository.create({
      name: createOrgDto.name,
      slug,
      logo: createOrgDto.logo,
      url: createOrgDto.url,
      createdBy: userId,
      country: createOrgDto.country,
      state: createOrgDto.state,
      city: createOrgDto.city,
      street: createOrgDto.street,
      postalCode: createOrgDto.postalCode,
      users: [user], // Add creator as user
    });

    await this.organizationRepository.save(organization);

    return {
      message: 'Organization created successfully',
      organization: {
        id: organization.id,
        name: organization.name,
        slug: organization.slug,
        createdBy: organization.createdBy,
      },
    };
  }

  // New endpoint: Check if slug is available (for frontend real-time validation)
  async validateSlugAvailability(slug: string): Promise<{
    available: boolean;
    slug: string;
    message: string;
    suggestions?: string[];
  }> {
    const normalizedSlug = slug.toLowerCase().trim();

    // Validate format
    try {
      this.validateSlug(normalizedSlug);
    } catch (error: unknown) {
      const errorMessage =
        error instanceof Error ? error.message : 'Invalid slug format';
      return {
        available: false,
        slug: normalizedSlug,
        message: errorMessage,
      };
    }

    const isAvailable = await this.checkSlugAvailability(normalizedSlug);

    if (isAvailable) {
      return {
        available: true,
        slug: normalizedSlug,
        message: `Slug "${normalizedSlug}" is available`,
      };
    } else {
      // Suggest alternative slugs
      const suggestions: string[] = [];
      for (let i = 1; i <= 3; i++) {
        const suggestion = `${normalizedSlug}-${i}`;
        const isSuggestionAvailable =
          await this.checkSlugAvailability(suggestion);
        if (isSuggestionAvailable) {
          suggestions.push(suggestion);
        }
      }

      return {
        available: false,
        slug: normalizedSlug,
        message: `Slug "${normalizedSlug}" is already taken`,
        suggestions: suggestions,
      };
    }
  }

  async getOrganizationBySlug(slug: string) {
    const organization = await this.organizationRepository.findOne({
      where: { slug: slug.toLowerCase().trim() },
      relations: ['users'],
    });

    if (!organization) {
      throw new NotFoundException('Organization not found');
    }

    return organization;
  }

  async getUserOrganizations(userId: number) {
    const user = await this.userRepository.findOne({
      where: { id: userId },
      relations: ['organizations'],
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    return {
      organizations: user.organizations,
    };
  }

  async updateOrganization(
    userId: number,
    organizationId: number,
    updateOrgDto: UpdateOrganizationDto,
  ) {
    const organization = await this.organizationRepository.findOne({
      where: { id: organizationId },
    });

    if (!organization) {
      throw new NotFoundException('Organization not found');
    }

    // Check if user is superadmin (created the organization)
    if (organization.createdBy !== userId) {
      throw new ForbiddenException(
        'Only superadmin can update organization settings',
      );
    }

    // Update fields
    if (updateOrgDto.name) {
      organization.name = updateOrgDto.name;
    }
    if (updateOrgDto.logo) {
      organization.logo = updateOrgDto.logo;
    }
    if (updateOrgDto.url) {
      organization.url = updateOrgDto.url;
    }
    if (updateOrgDto.currency) {
      organization.currency = updateOrgDto.currency;
    }
    if (updateOrgDto.currencySymbol) {
      organization.currencySymbol = updateOrgDto.currencySymbol;
    }
    if (updateOrgDto.timezone) {
      organization.timezone = updateOrgDto.timezone;
    }
    if (updateOrgDto.timezoneOffset) {
      organization.timezoneOffset = updateOrgDto.timezoneOffset;
    }
    if (updateOrgDto.dateFormat) {
      organization.dateFormat = updateOrgDto.dateFormat;
    }
    if (updateOrgDto.financialYearStart) {
      organization.financialYearStart = updateOrgDto.financialYearStart;
    }
    if (updateOrgDto.country) {
      organization.country = updateOrgDto.country;
    }
    if (updateOrgDto.state) {
      organization.state = updateOrgDto.state;
    }
    if (updateOrgDto.city) {
      organization.city = updateOrgDto.city;
    }
    if (updateOrgDto.street) {
      organization.street = updateOrgDto.street;
    }
    if (updateOrgDto.postalCode) {
      organization.postalCode = updateOrgDto.postalCode;
    }

    await this.organizationRepository.save(organization);

    return {
      message: 'Organization updated successfully',
      organization,
    };
  }

  async getOrganizationDetails(organizationId: number) {
    const organization = await this.organizationRepository.findOne({
      where: { id: organizationId },
      relations: ['users'],
    });

    if (!organization) {
      throw new NotFoundException('Organization not found');
    }

    return organization;
  }
}
