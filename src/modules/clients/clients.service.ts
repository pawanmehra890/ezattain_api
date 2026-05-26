import { Injectable, Logger, NotFoundException, ConflictException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';
import { Client } from './entities/client.entity';
import { CreateClientDto } from './dto/create-client.dto';
import { RemoveClientDto } from './dto/remove-client.dto';
import { Shelter } from '../shelters/entities/shelter.entity';
import { Employee } from '../employees/entities/employee.entity';
import { Attendance } from '../attendance/entities/attendance.entity';
import { ApiSyncLog } from '../../common/entities/api-sync-log.entity';
import { Room } from '../rooms/entities/room.entity';
import { StaffUser } from '../users/entities/user.entity';
import { PlanLimitsService } from '../member-plans/plan-limits.service';

@Injectable()
export class ClientsService {
  private readonly logger = new Logger(ClientsService.name);
  private readonly RATE_LIMIT_MS = 5 * 60 * 1000;

  constructor(
    @InjectRepository(Client) private clientRepo: Repository<Client>,
    @InjectRepository(Shelter) private shelterRepo: Repository<Shelter>,
    @InjectRepository(Employee) private employeeRepo: Repository<Employee>,
    @InjectRepository(Attendance) private attendanceRepo: Repository<Attendance>,
    @InjectRepository(ApiSyncLog) private apiSyncLogRepo: Repository<ApiSyncLog>,
    @InjectRepository(Room) private roomRepo: Repository<Room>,
    @InjectRepository(StaffUser) private userRepo: Repository<StaffUser>,
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
    private readonly planLimitsService: PlanLimitsService,
  ) { }

  private normalizeCountryCode(countryCode?: string): string {
    const raw = (countryCode || '+1').trim();
    if (!raw) return '+1';
    return raw.startsWith('+') ? raw : `+${raw.replace(/\D/g, '')}`;
  }

  private normalizeLocalPhone(phone?: string, countryCode?: string): string {
    let digits = (phone || '').replace(/\D/g, '');
    const codeDigits = this.normalizeCountryCode(countryCode).replace(/\D/g, '');
    if (codeDigits && digits.startsWith(codeDigits) && digits.length > 10) {
      digits = digits.slice(codeDigits.length);
    }
    return digits;
  }

  private normalizePhoneFields(phone?: string, countryCode?: string): { phone: string; countryCode: string } {
    const normalizedCountryCode = this.normalizeCountryCode(countryCode);
    const normalizedPhone = this.normalizeLocalPhone(phone, normalizedCountryCode);
    return { phone: normalizedPhone, countryCode: normalizedCountryCode };
  }

  private formatFullPhone(phone?: string, countryCode?: string): string {
    const { phone: localPhone, countryCode: code } = this.normalizePhoneFields(phone, countryCode);
    return `${code}${localPhone}`;
  }

  private async checkRateLimit(module: string, shelterId?: string): Promise<void> {
    const qb = this.apiSyncLogRepo.createQueryBuilder('log')
      .where('log.module = :module', { module })
      .orderBy('log.createdAt', 'DESC')
      .limit(1);
    if (shelterId) qb.andWhere('log.shelterId = :shelterId', { shelterId });
    const lastLog = await qb.getOne();
    if (lastLog) {
      const timeDiff = Date.now() - new Date(lastLog.createdAt).getTime();
      if (timeDiff < this.RATE_LIMIT_MS) {
        const remainingSeconds = Math.ceil((this.RATE_LIMIT_MS - timeDiff) / 1000);
        throw new BadRequestException({
          message: `Previous request in queue, please wait ${Math.ceil(remainingSeconds / 60)} min`,
          error: 'Rate Limit', remainingSeconds, module,
        });
      }
    }
  }

  async create(createClientDto: CreateClientDto, employeeId: string, companyId?: string) {
    if (!employeeId) throw new BadRequestException('Employee ID is required to create a client');

    const employee = await this.employeeRepo.findOne({ where: { id: employeeId } });
    if (!employee) throw new NotFoundException(`Employee with ID ${employeeId} not found`);
    if (!employee.shelterId) throw new BadRequestException(`Employee ${employeeId} does not have a shelter assigned`);

    const shelter = await this.shelterRepo.findOne({ where: { id: employee.shelterId } });
    if (!shelter) throw new NotFoundException(`Shelter with ID ${employee.shelterId} not found`);

    if (createClientDto.phone || createClientDto.countryCode) {
      const normalizedPhone = this.normalizePhoneFields(createClientDto.phone, createClientDto.countryCode);
      createClientDto.phone = normalizedPhone.phone;
      createClientDto.countryCode = normalizedPhone.countryCode;
    }

    const dupEmail = await this.clientRepo.findOne({ where: { email: createClientDto.email, shelterId: employee.shelterId } });
    if (dupEmail) throw new ConflictException(`Client with email ${createClientDto.email} already exists in this shelter`);

    const dupPhone = await this.clientRepo.findOne({
      where: { phone: createClientDto.phone, countryCode: createClientDto.countryCode, shelterId: employee.shelterId },
    });
    if (dupPhone) throw new ConflictException(`Client with phone ${this.formatFullPhone(createClientDto.phone, createClientDto.countryCode)} already exists in this shelter`);

    const resolvedCompanyId = companyId || shelter.companyId;
    if (resolvedCompanyId) {
      await this.planLimitsService.assertCanAdd(resolvedCompanyId, 'clients');
    }

    return this.clientRepo.save(this.clientRepo.create({
      ...createClientDto,
      shelterId: employee.shelterId,
      createdByEmployeeId: employeeId,
      ...(resolvedCompanyId ? { companyId: resolvedCompanyId } : {}),
    }));
  }

  async findAll(shelterId?: string, search?: string) {
    const qb = this.clientRepo.createQueryBuilder('c')
      .where('c.isActive = :active', { active: true })
      .andWhere("c.status = 'active'")
      .orderBy('c.fullName', 'ASC');
    if (shelterId) qb.andWhere('c.shelterId = :shelterId', { shelterId });
    if (search) {
      const s = `%${search.trim()}%`;
      qb.andWhere('(c.fullName ILIKE :s OR c.email ILIKE :s OR c.phone ILIKE :s OR c.caresId ILIKE :s)', { s });
    }
    return qb.getMany();
  }

  async findAllByShelter(shelterId: string) {
    return this.clientRepo.find({ where: { shelterId, isActive: true, status: 'active' }, order: { fullName: 'ASC' } });
  }

  async findOne(id: string, shelterId: string) {
    const client = await this.clientRepo.findOne({ where: { id, shelterId } });
    if (!client) throw new NotFoundException(`Client with ID ${id} not found in this shelter`);
    return client;
  }

  async findByEmployee(employeeId: string, shelterId: string) {
    return this.clientRepo.find({
      where: { createdByEmployeeId: employeeId, shelterId, isActive: true, status: 'active' },
      order: { fullName: 'ASC' },
    });
  }

  async update(id: string, shelterId: string, updateData: Partial<CreateClientDto>) {
    const client = await this.clientRepo.findOne({ where: { id } });
    if (!client) throw new NotFoundException(`Client with ID ${id} not found`);

    let targetShelterId = client.shelterId || shelterId;
    if (updateData.shelterId) {
      const newShelter = await this.shelterRepo.findOne({ where: { id: updateData.shelterId } });
      if (!newShelter) throw new NotFoundException(`Shelter with ID ${updateData.shelterId} not found`);
      targetShelterId = updateData.shelterId;
    }

    if (updateData.phone !== undefined || updateData.countryCode !== undefined) {
      const normalizedPhone = this.normalizePhoneFields(
        updateData.phone ?? client.phone,
        updateData.countryCode ?? client.countryCode,
      );
      updateData.phone = normalizedPhone.phone;
      updateData.countryCode = normalizedPhone.countryCode;
    }

    if (updateData.email && updateData.email !== client.email) {
      const dup = await this.clientRepo.findOne({ where: { email: updateData.email, shelterId: targetShelterId } });
      if (dup && dup.id !== id) throw new ConflictException(`Client with email ${updateData.email} already exists`);
    }
    if (
      (updateData.phone && updateData.phone !== client.phone) ||
      (updateData.countryCode && updateData.countryCode !== client.countryCode)
    ) {
      const dup = await this.clientRepo.findOne({
        where: {
          phone: updateData.phone ?? client.phone,
          countryCode: updateData.countryCode ?? client.countryCode,
          shelterId: targetShelterId,
        },
      });
      if (dup && dup.id !== id) {
        throw new ConflictException(`Client with phone ${this.formatFullPhone(updateData.phone ?? client.phone, updateData.countryCode ?? client.countryCode)} already exists`);
      }
    }

    Object.assign(client, updateData);
    if (updateData.shelterId) client.shelterId = targetShelterId;
    return this.clientRepo.save(client);
  }

  /**
   * Finds any beds assigned to this client (by enrollId) and clears them.
   * Looks up the StaffUser by email/phone to get the enrollId, then scans rooms.
   */
  private async unassignClientBeds(client: Client): Promise<void> {
    try {
      // Resolve the StaffUser associated with this client to get enrollId
      const user = await this.userRepo.findOne({
        where: [
          { email: client.email, shelterId: client.shelterId },
          { phone: client.phone, shelterId: client.shelterId },
        ],
      });
      if (!user) return; // No linked user — nothing to unassign

      const enrollIdNum = parseInt(String(user.enrollId), 10);
      if (isNaN(enrollIdNum) || enrollIdNum <= 0) return;

      // Find all rooms for this shelter and clear any bed assigned to this enrollId
      const rooms = await this.roomRepo.find({ where: { shelterId: client.shelterId } });
      const roomsToSave: Room[] = [];
      for (const room of rooms) {
        let changed = false;
        for (const bed of room.beds || []) {
          const bedEnrollId = typeof bed.assignedUserId === 'string'
            ? parseInt(bed.assignedUserId, 10)
            : bed.assignedUserId;
          if (bedEnrollId === enrollIdNum) {
            bed.assignedUserId = undefined;
            bed.assignedClientName = undefined;
            bed.status = 'vacant';
            changed = true;
          }
        }
        if (changed) roomsToSave.push(room);
      }
      if (roomsToSave.length > 0) {
        await this.roomRepo.save(roomsToSave);
        this.logger.log(`Unassigned beds for client ${client.id} (enrollId: ${enrollIdNum}) in ${roomsToSave.length} room(s)`);
      }
    } catch (err: any) {
      // Log but never let this block the deletion itself
      this.logger.warn(`Failed to unassign beds for client ${client.id}: ${err?.message}`);
    }
  }

  async remove(id: string, shelterId: string) {
    const client = await this.clientRepo.findOne({ where: { id, shelterId } });
    if (!client) throw new NotFoundException(`Client with ID ${id} not found in this shelter`);

    await this.unassignClientBeds(client);
    await this.attendanceRepo.delete({ staffName: client.fullName, shelterId });
    return this.clientRepo.remove(client);
  }

  async findOneByEmployee(id: string, employeeId: string, shelterId: string) {
    const client = await this.clientRepo.findOne({ where: { id, createdByEmployeeId: employeeId, shelterId } });
    if (!client) throw new NotFoundException(`Client with ID ${id} not found for this employee`);
    return client;
  }

  async updateByEmployee(id: string, employeeId: string, shelterId: string, updateData: Partial<CreateClientDto>) {
    const client = await this.clientRepo.findOne({ where: { id, createdByEmployeeId: employeeId } });
    if (!client) throw new NotFoundException(`Client with ID ${id} not found for this employee`);

    let targetShelterId = client.shelterId || shelterId;
    if (updateData.shelterId) {
      const newShelter = await this.shelterRepo.findOne({ where: { id: updateData.shelterId } });
      if (!newShelter) throw new NotFoundException(`Shelter with ID ${updateData.shelterId} not found`);
      targetShelterId = updateData.shelterId;
    }

    if (updateData.phone !== undefined || updateData.countryCode !== undefined) {
      const normalizedPhone = this.normalizePhoneFields(
        updateData.phone ?? client.phone,
        updateData.countryCode ?? client.countryCode,
      );
      updateData.phone = normalizedPhone.phone;
      updateData.countryCode = normalizedPhone.countryCode;
    }

    if (updateData.email && updateData.email !== client.email) {
      const dup = await this.clientRepo.findOne({ where: { email: updateData.email, shelterId: targetShelterId } });
      if (dup && dup.id !== id) throw new ConflictException(`Client with email ${updateData.email} already exists`);
    }
    if (
      (updateData.phone && updateData.phone !== client.phone) ||
      (updateData.countryCode && updateData.countryCode !== client.countryCode)
    ) {
      const dup = await this.clientRepo.findOne({
        where: {
          phone: updateData.phone ?? client.phone,
          countryCode: updateData.countryCode ?? client.countryCode,
          shelterId: targetShelterId,
        },
      });
      if (dup && dup.id !== id) {
        throw new ConflictException(`Client with phone ${this.formatFullPhone(updateData.phone ?? client.phone, updateData.countryCode ?? client.countryCode)} already exists`);
      }
    }

    Object.assign(client, updateData);
    if (updateData.shelterId) client.shelterId = targetShelterId;
    return this.clientRepo.save(client);
  }

  async removeByEmployee(id: string, employeeId: string, shelterId: string) {
    const client = await this.clientRepo.findOne({ where: { id, createdByEmployeeId: employeeId, shelterId } });
    if (!client) throw new NotFoundException(`Client with ID ${id} not found for this employee`);
    await this.unassignClientBeds(client);
    await this.attendanceRepo.delete({ staffName: client.fullName, shelterId });
    return this.clientRepo.remove(client);
  }

  async removeClient(removeClientDto: RemoveClientDto, shelterId?: string) {
    await this.checkRateLimit('CLIENTS', shelterId);

    const baseUrl = this.configService.get<string>('YUNATT_BASE_URL') || 'https://global.yunatt.com/api/v2';
    let apiToken = this.configService.get<string>('YUNATT_API_TOKEN') || 'b90fe4ac-3ad3-4141-96b3-3c064b6fd021';

    if (shelterId) {
      const shelter = await this.shelterRepo.findOne({ where: { id: shelterId } });
      if (shelter?.token) apiToken = shelter.token;
    }

    const requestBody = { apiToken, enrollId: removeClientDto.enrollId };
    let externalApiSuccess = false, externalApiResponse: any = null, externalApiError: string | null = null;
    const startTime = Date.now();

    try {
      const response = await firstValueFrom(this.httpService.post(`${baseUrl}/removeUser`, requestBody));
      const endTime = Date.now();
      if (response.data.result !== 200) {
        externalApiError = `External API error: ${response.data.msg} (errCode: ${response.data.errCode})`;
      } else {
        externalApiSuccess = true;
        externalApiResponse = response.data;
      }
      await this.apiSyncLogRepo.save(this.apiSyncLogRepo.create({
        shelterId, url: `${baseUrl}/removeUser`,
        startTime: new Date(startTime), endTime: new Date(endTime),
        durationMs: endTime - startTime,
        status: externalApiSuccess ? 'SUCCESS' : 'FAILURE',
        statusCode: response.data.result,
        errorMessage: externalApiError || undefined,
        module: 'CLIENTS',
      }));
    } catch (error: any) {
      externalApiError = error.message;
      this.logger.warn(`External API call failed: ${externalApiError}`);
    }

    // Delete attendance by enrollId
    if (removeClientDto.enrollId?.length > 0) {
      const enrollIds = removeClientDto.enrollId.map(id => typeof id === 'string' ? parseInt(id, 10) : id).filter(id => !isNaN(id) && id > 0);
      if (enrollIds.length > 0) {
        const deleted = await this.attendanceRepo.createQueryBuilder().delete().where('enrollId IN (:...enrollIds)', { enrollIds }).execute();
        this.logger.log(`Deleted ${deleted.affected} attendance records`);
      }
    }

    const removedClients: string[] = [], notFoundClients: string[] = [];
    if ((removeClientDto.clientIds?.length ?? 0) > 0) {
      for (const clientId of removeClientDto.clientIds!) {
        try {
          const client = await this.clientRepo.findOne({ where: { id: clientId } });
          if (client) {
            await this.unassignClientBeds(client);
            if (client.shelterId) await this.attendanceRepo.delete({ staffName: client.fullName, shelterId: client.shelterId });
            await this.clientRepo.remove(client);
            removedClients.push(clientId);
          } else {
            notFoundClients.push(clientId);
          }
        } catch (error: any) {
          notFoundClients.push(clientId);
        }
      }
    }

    const result: any = {
      message: externalApiSuccess ? 'Clients removed from external API and local database' : 'Clients removed from local database (external API failed)',
      localDatabase: { removed: removedClients, notFound: notFoundClients, totalRemoved: removedClients.length },
    };
    if (externalApiSuccess) result.externalApiResponse = externalApiResponse;
    else result.externalApiError = externalApiError;
    return result;
  }
}
