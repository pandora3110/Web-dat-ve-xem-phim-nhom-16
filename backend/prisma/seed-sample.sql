-- MySQL 8. Import after creating the Prisma schema. Development data only.
-- Accounts: admin@demo.example and user@demo.example / Demo123!
SET NAMES utf8mb4;
START TRANSACTION;
SET @hash = '$2b$10$QCi2GG67EIWZYvVIIQ45YOylkZJl9d0eGdXdQHFlwyVkNW3p0521m';
SET @exists = (SELECT COUNT(*) FROM `User` WHERE email='admin@demo.example');
INSERT INTO `User` (`name`,`email`,`password`,`role`)
SELECT 'Quản trị mẫu','admin@demo.example',@hash,'ADMIN' WHERE @exists = 0;
SET @exists = (SELECT COUNT(*) FROM `User` WHERE email='user@demo.example');
INSERT INTO `User` (`name`,`email`,`password`,`role`)
SELECT 'Khách hàng mẫu','user@demo.example',@hash,'USER' WHERE @exists = 0;
SET @user = (SELECT id FROM `User` WHERE email='user@demo.example');

SET @exists = (SELECT COUNT(*) FROM `Movie` WHERE title='Hành Tinh Xa');
INSERT INTO `Movie` (`title`,`description`,`duration`,`releaseDate`)
SELECT 'Hành Tinh Xa','Hành trình khám phá một hành tinh bí ẩn.',120,'2026-01-10' WHERE @exists = 0;
SET @exists = (SELECT COUNT(*) FROM `Movie` WHERE title='Mùa Hè Trong Tim');
INSERT INTO `Movie` (`title`,`description`,`duration`,`releaseDate`)
SELECT 'Mùa Hè Trong Tim','Một câu chuyện tình bạn mùa hè.',105,'2026-02-14' WHERE @exists = 0;
SET @exists = (SELECT COUNT(*) FROM `Movie` WHERE title='Biệt Đội Rừng Xanh');
INSERT INTO `Movie` (`title`,`description`,`duration`,`releaseDate`)
SELECT 'Biệt Đội Rừng Xanh','Những người bạn động vật phiêu lưu trong rừng.',90,'2026-03-01' WHERE @exists = 0;
SET @movie1 = (SELECT MIN(id) FROM `Movie` WHERE title='Hành Tinh Xa');
SET @movie2 = (SELECT MIN(id) FROM `Movie` WHERE title='Mùa Hè Trong Tim');
SET @movie3 = (SELECT MIN(id) FROM `Movie` WHERE title='Biệt Đội Rừng Xanh');

SET @exists = (SELECT COUNT(*) FROM `Theater` WHERE name='Rạp Mẫu Quận 1');
INSERT INTO `Theater` (`name`,`location`)
SELECT 'Rạp Mẫu Quận 1','Quận 1, TP. Hồ Chí Minh' WHERE @exists = 0;
SET @exists = (SELECT COUNT(*) FROM `Theater` WHERE name='Rạp Mẫu Thủ Đức');
INSERT INTO `Theater` (`name`,`location`)
SELECT 'Rạp Mẫu Thủ Đức','Thủ Đức, TP. Hồ Chí Minh' WHERE @exists = 0;
SET @theater1 = (SELECT MIN(id) FROM `Theater` WHERE name='Rạp Mẫu Quận 1');
SET @theater2 = (SELECT MIN(id) FROM `Theater` WHERE name='Rạp Mẫu Thủ Đức');
SET @exists = (SELECT COUNT(*) FROM `Room` WHERE theaterId=@theater1 AND name='Phòng 1');
INSERT INTO `Room` (`name`,`theaterId`) SELECT 'Phòng 1',@theater1 WHERE @exists = 0;
SET @exists = (SELECT COUNT(*) FROM `Room` WHERE theaterId=@theater1 AND name='Phòng 2');
INSERT INTO `Room` (`name`,`theaterId`) SELECT 'Phòng 2',@theater1 WHERE @exists = 0;
SET @exists = (SELECT COUNT(*) FROM `Room` WHERE theaterId=@theater2 AND name='Phòng 1');
INSERT INTO `Room` (`name`,`theaterId`) SELECT 'Phòng 1',@theater2 WHERE @exists = 0;
SET @room1 = (SELECT MIN(id) FROM `Room` WHERE theaterId=@theater1 AND name='Phòng 1');
SET @room2 = (SELECT MIN(id) FROM `Room` WHERE theaterId=@theater1 AND name='Phòng 2');
SET @room3 = (SELECT MIN(id) FROM `Room` WHERE theaterId=@theater2 AND name='Phòng 1');
SET @exists = (SELECT COUNT(*) FROM `Showtime` WHERE roomId=@room1 AND startTime=@time1);
INSERT INTO `Seat` (`roomId`,`seatNumber`)
SELECT r.id, CONCAT(rows_list.letter, nums.n)
FROM `Room` r
CROSS JOIN (SELECT 'A' AS letter UNION ALL SELECT 'B' UNION ALL SELECT 'C' UNION ALL SELECT 'D' UNION ALL SELECT 'E') rows_list
CROSS JOIN (SELECT 1 AS n UNION ALL SELECT 2 UNION ALL SELECT 3 UNION ALL SELECT 4 UNION ALL SELECT 5 UNION ALL SELECT 6 UNION ALL SELECT 7 UNION ALL SELECT 8) nums
LEFT JOIN `Seat` s ON s.roomId=r.id AND s.seatNumber=CONCAT(rows_list.letter,nums.n)
WHERE r.id IN (@room1,@room2,@room3) AND s.id IS NULL;

-- Tomorrow, using the MySQL session time zone. Reimporting on another day adds new showtimes.
SET @day = DATE_ADD(CURDATE(), INTERVAL 1 DAY);
SET @time1 = TIMESTAMP(@day,'10:00:00');
SET @time2 = TIMESTAMP(@day,'14:00:00');
SET @time3 = TIMESTAMP(@day,'18:00:00');
SET @exists = (SELECT COUNT(*) FROM `Showtime` WHERE roomId=@room1 AND startTime=@time1);
INSERT INTO `Showtime` (`movieId`,`roomId`,`startTime`,`price`) SELECT @movie1,@room1,@time1,95000 WHERE @exists = 0;
SET @exists = (SELECT COUNT(*) FROM `Showtime` WHERE roomId=@room2 AND startTime=@time2);
INSERT INTO `Showtime` (`movieId`,`roomId`,`startTime`,`price`) SELECT @movie2,@room2,@time2,85000 WHERE @exists = 0;
SET @exists = (SELECT COUNT(*) FROM `Showtime` WHERE roomId=@room3 AND startTime=@time3);
INSERT INTO `Showtime` (`movieId`,`roomId`,`startTime`,`price`) SELECT @movie3,@room3,@time3,75000 WHERE @exists = 0;
SET @show = (SELECT MIN(id) FROM `Showtime` WHERE roomId=@room1 AND startTime=@time1);
SET @exists = (SELECT COUNT(*) FROM `Booking` WHERE userId=@user AND showtimeId=@show);
INSERT INTO `Booking` (`userId`,`showtimeId`,`totalPrice`,`status`)
SELECT @user,@show,190000,'CONFIRMED' WHERE @exists = 0;
SET @booking = (SELECT MIN(id) FROM `Booking` WHERE userId=@user AND showtimeId=@show);
SET @exists = (SELECT COUNT(*) FROM `Payment` WHERE bookingId=@booking);
INSERT INTO `BookingSeat` (`bookingId`,`seatId`)
SELECT @booking,s.id FROM `Seat` s LEFT JOIN `BookingSeat` bs ON bs.bookingId=@booking AND bs.seatId=s.id
WHERE s.roomId=@room1 AND s.seatNumber IN ('A1','A2') AND bs.id IS NULL;
SET @exists = (SELECT COUNT(*) FROM `Payment` WHERE bookingId=@booking);
INSERT INTO `Payment` (`bookingId`,`amount`,`status`,`method`)
SELECT @booking,190000,'SUCCESS','CASH' WHERE @exists = 0;
SET @exists = (SELECT COUNT(*) FROM `Review` WHERE userId=@user AND movieId=@movie1);
INSERT INTO `Review` (`userId`,`movieId`,`rating`,`comment`)
SELECT @user,@movie1,5,'Phim hay, hình ảnh đẹp.' WHERE @exists = 0;
SET @exists = (SELECT COUNT(*) FROM `Promotion` WHERE code='DEMO10');
INSERT INTO `Promotion` (`code`,`discountPercent`,`startDate`,`endDate`)
SELECT 'DEMO10',10,CURDATE(),DATE_ADD(CURDATE(),INTERVAL 30 DAY) WHERE @exists = 0;
COMMIT;
