-- Run once against the existing movie_booking database before deploying VNPay.
ALTER TABLE `Booking`
  ADD COLUMN `expiresAt` DATETIME(3) NULL;

ALTER TABLE `Payment`
  ADD COLUMN `transactionRef` VARCHAR(191) NULL,
  ADD COLUMN `transactionNo` VARCHAR(191) NULL,
  ADD COLUMN `paidAt` DATETIME(3) NULL;

CREATE UNIQUE INDEX `Payment_transactionRef_key` ON `Payment` (`transactionRef`);
