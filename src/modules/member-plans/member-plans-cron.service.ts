import { Injectable, Logger } from "@nestjs/common";
import { Cron, CronExpression } from "@nestjs/schedule";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository, In, LessThanOrEqual } from "typeorm";
import { PlanSubscription } from "./entities/plan-subscription.entity";
import { AuthUser } from "../auth/entities/auth-user.entity";
import { EmailService } from "../email/email.service";

@Injectable()
export class MemberPlansCronService {
  private readonly logger = new Logger(MemberPlansCronService.name);

  constructor(
    @InjectRepository(PlanSubscription)
    private readonly subRepo: Repository<PlanSubscription>,
    @InjectRepository(AuthUser)
    private readonly userRepo: Repository<AuthUser>,
    private readonly emailService: EmailService,
  ) { }

  @Cron(CronExpression.EVERY_DAY_AT_1AM)
  async handlePlanExpiryNotifications() {
    this.logger.log("Running daily plan expiry check...");
    try {
      const targetDate = new Date();
      targetDate.setDate(targetDate.getDate() + 7);
      const targetDateStr = targetDate.toISOString().split("T")[0];

      const activeSubs = await this.subRepo.find({
        where: {
          status: In(["active", "trial"]),
          isDeleted: false,
          endDate: LessThanOrEqual(targetDateStr),
        },
        relations: ["plan"],
      });


      const today = new Date();
      // Reset hours to start of day for comparison
      today.setHours(0, 0, 0, 0);

      let processedCount = 0;

      for (const sub of activeSubs) {
        if (!sub.endDate) continue;

        const endDate = new Date(sub.endDate);
        endDate.setHours(0, 0, 0, 0);

        const diffTime = endDate.getTime() - today.getTime();
        const diffDays = Math.ceil(diffTime / (1000 * 3600 * 24));

        let shouldNotify = false;
        let markFlag = "";

        if (diffDays <= 7 && !sub.notified7DaysBefore) {
          shouldNotify = true;
          markFlag = "notified7DaysBefore";
        } else if (diffDays <= 3 && !sub.notified3DaysBefore) {
          shouldNotify = true;
          markFlag = "notified3DaysBefore";
        } else if (diffDays <= 0 && !sub.notified0Days) {
          shouldNotify = true;
          markFlag = "notified0Days";
        }

        if (shouldNotify) {
          // Send email
          // First resolve the company email
          let email = "";
          let companyName = "Valued Customer";

          if (sub.companyId) {
            const company = await this.userRepo.findOne({ where: { id: sub.companyId } });
            if (company) {
              email = company.email;
              companyName = [company.firstName, company.lastName].filter(Boolean).join(" ").trim() || "Company";
            }
          }

          if (email) {
            const renewalLink = "https://ezattain.com/company/billing"; // adjust as per frontend config if needed
            const planName = sub.plan?.name || "EZAttain Plan";

            await this.emailService.sendPlanExpiryEmail(
              email,
              companyName,
              planName,
              diffDays,
              sub.endDate,
              renewalLink
            );

            // Update flag
            (sub as any)[markFlag] = true;

            // Optionally update status to expired if days <= 0
            if (diffDays <= 0) {
              sub.status = "expired";
            }

            await this.subRepo.save(sub);
            processedCount++;
            this.logger.log(`Sent expiry notification (${markFlag}) to ${email} for subscription ${sub.id}`);
          }
        }
      }

      this.logger.log(`Plan expiry check completed. Processed ${processedCount} notifications.`);
    } catch (error) {
      this.logger.error(`Failed to process plan expiry notifications: ${error.message}`, error.stack);
    }
  }
}
