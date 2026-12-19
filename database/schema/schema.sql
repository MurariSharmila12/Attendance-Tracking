-- Calibo AI Academy — Attendance Tracking MySQL 8.0 Schema
-- Target Database: `Attendance Tracking` (utf8mb4_unicode_ci)

CREATE DATABASE IF NOT EXISTS `Attendance Tracking` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE `Attendance Tracking`;

CREATE TABLE courses (
	id BIGINT NOT NULL AUTO_INCREMENT, 
	code VARCHAR(40) NOT NULL, 
	name VARCHAR(150) NOT NULL, 
	description TEXT, 
	duration_weeks INTEGER, 
	is_active BOOL NOT NULL DEFAULT '1', 
	created_at DATETIME NOT NULL DEFAULT now(), 
	updated_at DATETIME NOT NULL DEFAULT now(), 
	PRIMARY KEY (id), 
	UNIQUE (code), 
	UNIQUE (name)
)CHARSET=utf8mb4 ENGINE=InnoDB;

CREATE TABLE permissions (
	id INTEGER NOT NULL AUTO_INCREMENT, 
	code VARCHAR(64) NOT NULL, 
	module VARCHAR(64) NOT NULL, 
	description VARCHAR(255), 
	created_at DATETIME NOT NULL DEFAULT now(), 
	updated_at DATETIME NOT NULL DEFAULT now(), 
	PRIMARY KEY (id), 
	UNIQUE (code)
)CHARSET=utf8mb4 ENGINE=InnoDB;

CREATE TABLE roles (
	id INTEGER NOT NULL AUTO_INCREMENT, 
	name VARCHAR(32) NOT NULL, 
	display_name VARCHAR(64) NOT NULL, 
	description VARCHAR(255), 
	created_at DATETIME NOT NULL DEFAULT now(), 
	updated_at DATETIME NOT NULL DEFAULT now(), 
	PRIMARY KEY (id), 
	UNIQUE (name)
)CHARSET=utf8mb4 ENGINE=InnoDB;

CREATE TABLE batches (
	id BIGINT NOT NULL AUTO_INCREMENT, 
	batch_code VARCHAR(40) NOT NULL, 
	name VARCHAR(150) NOT NULL, 
	course_id BIGINT NOT NULL, 
	start_date DATE NOT NULL, 
	end_date DATE NOT NULL, 
	status ENUM('active','completed','inactive') NOT NULL DEFAULT 'active', 
	description TEXT, 
	created_at DATETIME NOT NULL DEFAULT now(), 
	updated_at DATETIME NOT NULL DEFAULT now(), 
	PRIMARY KEY (id), 
	UNIQUE (batch_code), 
	UNIQUE (name), 
	FOREIGN KEY(course_id) REFERENCES courses (id) ON DELETE RESTRICT
)CHARSET=utf8mb4 ENGINE=InnoDB;
CREATE INDEX ix_batches_status_dates ON batches (status, start_date, end_date);

CREATE TABLE role_permissions (
	role_id INTEGER NOT NULL, 
	permission_id INTEGER NOT NULL, 
	PRIMARY KEY (role_id, permission_id), 
	CONSTRAINT uq_role_permission UNIQUE (role_id, permission_id), 
	FOREIGN KEY(role_id) REFERENCES roles (id) ON DELETE RESTRICT, 
	FOREIGN KEY(permission_id) REFERENCES permissions (id) ON DELETE RESTRICT
)CHARSET=utf8mb4 ENGINE=InnoDB;

CREATE TABLE users (
	id BIGINT NOT NULL AUTO_INCREMENT, 
	email VARCHAR(191) NOT NULL, 
	username VARCHAR(100) NOT NULL, 
	password_hash VARCHAR(255) NOT NULL, 
	role_id INTEGER NOT NULL, 
	full_name VARCHAR(150) NOT NULL, 
	mobile_number VARCHAR(20), 
	status ENUM('active','inactive') NOT NULL DEFAULT 'active', 
	last_login_at DATETIME, 
	created_at DATETIME NOT NULL DEFAULT now(), 
	updated_at DATETIME NOT NULL DEFAULT now(), 
	PRIMARY KEY (id), 
	UNIQUE (email), 
	UNIQUE (username), 
	FOREIGN KEY(role_id) REFERENCES roles (id) ON DELETE RESTRICT
)CHARSET=utf8mb4 ENGINE=InnoDB;
CREATE INDEX ix_users_role_status ON users (role_id, status);

CREATE TABLE academy_settings (
	id BIGINT NOT NULL AUTO_INCREMENT, 
	setting_key VARCHAR(100) NOT NULL, 
	setting_value TEXT NOT NULL, 
	value_type VARCHAR(20) NOT NULL, 
	description VARCHAR(255), 
	updated_by BIGINT, 
	updated_at DATETIME NOT NULL DEFAULT now(), 
	PRIMARY KEY (id), 
	UNIQUE (setting_key), 
	FOREIGN KEY(updated_by) REFERENCES users (id) ON DELETE RESTRICT
)CHARSET=utf8mb4 ENGINE=InnoDB;

CREATE TABLE activity_logs (
	id BIGINT NOT NULL AUTO_INCREMENT, 
	actor_id BIGINT, 
	action VARCHAR(80) NOT NULL, 
	entity_type VARCHAR(64) NOT NULL, 
	entity_id BIGINT, 
	summary VARCHAR(255) NOT NULL, 
	details_json TEXT, 
	ip_address VARCHAR(64), 
	created_at DATETIME NOT NULL DEFAULT now(), 
	PRIMARY KEY (id), 
	FOREIGN KEY(actor_id) REFERENCES users (id) ON DELETE RESTRICT
)CHARSET=utf8mb4 ENGINE=InnoDB;
CREATE INDEX ix_activity_logs_created ON activity_logs (created_at);
CREATE INDEX ix_activity_logs_entity ON activity_logs (entity_type, entity_id);

CREATE TABLE attendance_submissions (
	id BIGINT NOT NULL AUTO_INCREMENT, 
	batch_id BIGINT NOT NULL, 
	attendance_date DATE NOT NULL, 
	submitted_by BIGINT NOT NULL, 
	idempotency_key VARCHAR(100), 
	total_marked INTEGER NOT NULL, 
	submitted_at DATETIME NOT NULL DEFAULT now(), 
	PRIMARY KEY (id), 
	FOREIGN KEY(batch_id) REFERENCES batches (id) ON DELETE RESTRICT, 
	FOREIGN KEY(submitted_by) REFERENCES users (id) ON DELETE RESTRICT, 
	UNIQUE (idempotency_key)
)CHARSET=utf8mb4 ENGINE=InnoDB;
CREATE INDEX ix_att_sub_batch_date ON attendance_submissions (batch_id, attendance_date);

CREATE TABLE holidays (
	id BIGINT NOT NULL AUTO_INCREMENT, 
	holiday_date DATE NOT NULL, 
	name VARCHAR(150) NOT NULL, 
	description TEXT, 
	holiday_type ENUM('national','academy','batch_specific') NOT NULL DEFAULT 'academy', 
	batch_id BIGINT, 
	is_active BOOL NOT NULL DEFAULT '1', 
	created_by BIGINT NOT NULL, 
	created_at DATETIME NOT NULL DEFAULT now(), 
	updated_at DATETIME NOT NULL DEFAULT now(), 
	PRIMARY KEY (id), 
	FOREIGN KEY(batch_id) REFERENCES batches (id) ON DELETE RESTRICT, 
	FOREIGN KEY(created_by) REFERENCES users (id) ON DELETE RESTRICT
)CHARSET=utf8mb4 ENGINE=InnoDB;
CREATE INDEX ix_holidays_date_active ON holidays (holiday_date, is_active);

CREATE TABLE learners (
	id BIGINT NOT NULL AUTO_INCREMENT, 
	learner_code VARCHAR(40) NOT NULL, 
	user_id BIGINT NOT NULL, 
	course_id BIGINT NOT NULL, 
	joining_date DATE NOT NULL, 
	status ENUM('active','inactive') NOT NULL DEFAULT 'active', 
	created_at DATETIME NOT NULL DEFAULT now(), 
	updated_at DATETIME NOT NULL DEFAULT now(), 
	PRIMARY KEY (id), 
	UNIQUE (learner_code), 
	UNIQUE (user_id), 
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE RESTRICT, 
	FOREIGN KEY(course_id) REFERENCES courses (id) ON DELETE RESTRICT
)CHARSET=utf8mb4 ENGINE=InnoDB;
CREATE INDEX ix_learners_status_course ON learners (status, course_id);

CREATE TABLE notifications (
	id BIGINT NOT NULL AUTO_INCREMENT, 
	user_id BIGINT NOT NULL, 
	title VARCHAR(150) NOT NULL, 
	message TEXT NOT NULL, 
	event_type VARCHAR(64) NOT NULL, 
	entity_type VARCHAR(64), 
	entity_id BIGINT, 
	action_url VARCHAR(255), 
	is_read BOOL NOT NULL DEFAULT '0', 
	read_at DATETIME, 
	created_at DATETIME NOT NULL DEFAULT now(), 
	PRIMARY KEY (id), 
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE RESTRICT
)CHARSET=utf8mb4 ENGINE=InnoDB;
CREATE INDEX ix_notifications_user_read_created ON notifications (user_id, is_read, created_at);

CREATE TABLE password_reset_tokens (
	id BIGINT NOT NULL AUTO_INCREMENT, 
	user_id BIGINT NOT NULL, 
	token_hash VARCHAR(64) NOT NULL, 
	expires_at DATETIME NOT NULL, 
	used_at DATETIME, 
	created_at DATETIME NOT NULL DEFAULT now(), 
	PRIMARY KEY (id), 
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE RESTRICT, 
	UNIQUE (token_hash)
)CHARSET=utf8mb4 ENGINE=InnoDB;
CREATE INDEX ix_pwd_reset_user_expires ON password_reset_tokens (user_id, expires_at);

CREATE TABLE refresh_tokens (
	id BIGINT NOT NULL AUTO_INCREMENT, 
	user_id BIGINT NOT NULL, 
	token_hash VARCHAR(64) NOT NULL, 
	remember_me BOOL NOT NULL, 
	expires_at DATETIME NOT NULL, 
	revoked_at DATETIME, 
	created_at DATETIME NOT NULL DEFAULT now(), 
	PRIMARY KEY (id), 
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE RESTRICT, 
	UNIQUE (token_hash)
)CHARSET=utf8mb4 ENGINE=InnoDB;
CREATE INDEX ix_refresh_tokens_user_expires ON refresh_tokens (user_id, expires_at);

CREATE TABLE trainers (
	id BIGINT NOT NULL AUTO_INCREMENT, 
	trainer_code VARCHAR(40) NOT NULL, 
	user_id BIGINT NOT NULL, 
	specialization VARCHAR(150), 
	joining_date DATE NOT NULL, 
	status ENUM('active','inactive') NOT NULL DEFAULT 'active', 
	created_at DATETIME NOT NULL DEFAULT now(), 
	updated_at DATETIME NOT NULL DEFAULT now(), 
	PRIMARY KEY (id), 
	UNIQUE (trainer_code), 
	UNIQUE (user_id), 
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE RESTRICT
)CHARSET=utf8mb4 ENGINE=InnoDB;

CREATE TABLE working_day_settings (
	id SMALLINT NOT NULL AUTO_INCREMENT, 
	day_of_week SMALLINT NOT NULL, 
	day_name VARCHAR(20) NOT NULL, 
	is_working_day BOOL NOT NULL, 
	updated_by BIGINT, 
	updated_at DATETIME NOT NULL DEFAULT now(), 
	PRIMARY KEY (id), 
	UNIQUE (day_of_week), 
	FOREIGN KEY(updated_by) REFERENCES users (id) ON DELETE RESTRICT
)CHARSET=utf8mb4 ENGINE=InnoDB;

CREATE TABLE learner_batches (
	id BIGINT NOT NULL AUTO_INCREMENT, 
	learner_id BIGINT NOT NULL, 
	batch_id BIGINT NOT NULL, 
	assigned_from DATE NOT NULL, 
	assigned_to DATE, 
	is_active BOOL NOT NULL DEFAULT '1', 
	active_flag SMALLINT, 
	transfer_reason VARCHAR(255), 
	assigned_by BIGINT, 
	created_at DATETIME NOT NULL DEFAULT now(), 
	updated_at DATETIME NOT NULL DEFAULT now(), 
	PRIMARY KEY (id), 
	CONSTRAINT uq_learner_one_active_batch UNIQUE (learner_id, active_flag), 
	FOREIGN KEY(learner_id) REFERENCES learners (id) ON DELETE RESTRICT, 
	FOREIGN KEY(batch_id) REFERENCES batches (id) ON DELETE RESTRICT, 
	FOREIGN KEY(assigned_by) REFERENCES users (id) ON DELETE RESTRICT
)CHARSET=utf8mb4 ENGINE=InnoDB;
CREATE INDEX ix_learner_batches_batch_dates ON learner_batches (batch_id, is_active, assigned_from, assigned_to);

CREATE TABLE leave_applications (
	id BIGINT NOT NULL AUTO_INCREMENT, 
	learner_id BIGINT NOT NULL, 
	batch_id BIGINT NOT NULL, 
	leave_type ENUM('full_day','half_day') NOT NULL, 
	half_day_session ENUM('first_half','second_half'), 
	from_date DATE NOT NULL, 
	to_date DATE NOT NULL, 
	leave_days NUMERIC(5, 2) NOT NULL, 
	reason TEXT NOT NULL, 
	status ENUM('pending','approved','rejected','cancelled') NOT NULL DEFAULT 'pending', 
	submitted_at DATETIME NOT NULL DEFAULT now(), 
	decided_by BIGINT, 
	decided_at DATETIME, 
	reviewer_remarks TEXT, 
	created_at DATETIME NOT NULL DEFAULT now(), 
	updated_at DATETIME NOT NULL DEFAULT now(), 
	PRIMARY KEY (id), 
	FOREIGN KEY(learner_id) REFERENCES learners (id) ON DELETE RESTRICT, 
	FOREIGN KEY(batch_id) REFERENCES batches (id) ON DELETE RESTRICT, 
	FOREIGN KEY(decided_by) REFERENCES users (id) ON DELETE RESTRICT
)CHARSET=utf8mb4 ENGINE=InnoDB;
CREATE INDEX ix_leave_batch_status ON leave_applications (batch_id, status);
CREATE INDEX ix_leave_learner_status_dates ON leave_applications (learner_id, status, from_date, to_date);

CREATE TABLE trainer_batches (
	id BIGINT NOT NULL AUTO_INCREMENT, 
	trainer_id BIGINT NOT NULL, 
	batch_id BIGINT NOT NULL, 
	assigned_from DATE NOT NULL, 
	assigned_to DATE, 
	is_active BOOL NOT NULL DEFAULT '1', 
	active_flag SMALLINT, 
	assigned_by BIGINT, 
	created_at DATETIME NOT NULL DEFAULT now(), 
	updated_at DATETIME NOT NULL DEFAULT now(), 
	PRIMARY KEY (id), 
	CONSTRAINT uq_trainer_batch_active UNIQUE (trainer_id, batch_id, active_flag), 
	FOREIGN KEY(trainer_id) REFERENCES trainers (id) ON DELETE RESTRICT, 
	FOREIGN KEY(batch_id) REFERENCES batches (id) ON DELETE RESTRICT, 
	FOREIGN KEY(assigned_by) REFERENCES users (id) ON DELETE RESTRICT
)CHARSET=utf8mb4 ENGINE=InnoDB;
CREATE INDEX ix_trainer_batches_batch_active ON trainer_batches (batch_id, is_active);

CREATE TABLE attendance (
	id BIGINT NOT NULL AUTO_INCREMENT, 
	learner_id BIGINT NOT NULL, 
	batch_id BIGINT NOT NULL, 
	attendance_date DATE NOT NULL, 
	status ENUM('present','absent','late','on_leave') NOT NULL, 
	remarks VARCHAR(500), 
	leave_application_id BIGINT, 
	is_half_day_leave BOOL NOT NULL DEFAULT '0', 
	is_locked_by_leave BOOL NOT NULL DEFAULT '0', 
	submission_id BIGINT, 
	marked_by BIGINT NOT NULL, 
	updated_by BIGINT, 
	created_at DATETIME NOT NULL DEFAULT now(), 
	updated_at DATETIME NOT NULL DEFAULT now(), 
	PRIMARY KEY (id), 
	CONSTRAINT uq_attendance_learner_batch_date UNIQUE (learner_id, batch_id, attendance_date), 
	FOREIGN KEY(learner_id) REFERENCES learners (id) ON DELETE RESTRICT, 
	FOREIGN KEY(batch_id) REFERENCES batches (id) ON DELETE RESTRICT, 
	FOREIGN KEY(leave_application_id) REFERENCES leave_applications (id) ON DELETE RESTRICT, 
	FOREIGN KEY(submission_id) REFERENCES attendance_submissions (id) ON DELETE RESTRICT, 
	FOREIGN KEY(marked_by) REFERENCES users (id) ON DELETE RESTRICT, 
	FOREIGN KEY(updated_by) REFERENCES users (id) ON DELETE RESTRICT
)CHARSET=utf8mb4 ENGINE=InnoDB;
CREATE INDEX ix_attendance_batch_date_status ON attendance (batch_id, attendance_date, status);
CREATE INDEX ix_attendance_learner_date ON attendance (learner_id, attendance_date);

CREATE TABLE leave_approvals (
	id BIGINT NOT NULL AUTO_INCREMENT, 
	leave_application_id BIGINT NOT NULL, 
	action ENUM('approved','rejected','cancelled') NOT NULL, 
	acted_by BIGINT NOT NULL, 
	remarks TEXT, 
	acted_at DATETIME NOT NULL DEFAULT now(), 
	PRIMARY KEY (id), 
	FOREIGN KEY(leave_application_id) REFERENCES leave_applications (id) ON DELETE RESTRICT, 
	FOREIGN KEY(acted_by) REFERENCES users (id) ON DELETE RESTRICT
)CHARSET=utf8mb4 ENGINE=InnoDB;
CREATE INDEX ix_leave_approvals_app ON leave_approvals (leave_application_id, acted_at);

CREATE TABLE leave_documents (
	id BIGINT NOT NULL AUTO_INCREMENT, 
	leave_application_id BIGINT NOT NULL, 
	original_filename VARCHAR(255) NOT NULL, 
	stored_filename VARCHAR(255) NOT NULL, 
	mime_type VARCHAR(100) NOT NULL, 
	file_size_bytes BIGINT NOT NULL, 
	uploaded_by BIGINT NOT NULL, 
	uploaded_at DATETIME NOT NULL DEFAULT now(), 
	PRIMARY KEY (id), 
	FOREIGN KEY(leave_application_id) REFERENCES leave_applications (id) ON DELETE RESTRICT, 
	UNIQUE (stored_filename), 
	FOREIGN KEY(uploaded_by) REFERENCES users (id) ON DELETE RESTRICT
)CHARSET=utf8mb4 ENGINE=InnoDB;

CREATE TABLE attendance_audit_logs (
	id BIGINT NOT NULL AUTO_INCREMENT, 
	attendance_id BIGINT NOT NULL, 
	learner_id BIGINT NOT NULL, 
	batch_id BIGINT NOT NULL, 
	attendance_date DATE NOT NULL, 
	old_status VARCHAR(32) NOT NULL, 
	new_status VARCHAR(32) NOT NULL, 
	old_remarks VARCHAR(500), 
	new_remarks VARCHAR(500), 
	reason TEXT NOT NULL, 
	corrected_by BIGINT NOT NULL, 
	corrected_at DATETIME NOT NULL DEFAULT now(), 
	PRIMARY KEY (id), 
	FOREIGN KEY(attendance_id) REFERENCES attendance (id) ON DELETE RESTRICT, 
	FOREIGN KEY(learner_id) REFERENCES learners (id) ON DELETE RESTRICT, 
	FOREIGN KEY(batch_id) REFERENCES batches (id) ON DELETE RESTRICT, 
	FOREIGN KEY(corrected_by) REFERENCES users (id) ON DELETE RESTRICT
)CHARSET=utf8mb4 ENGINE=InnoDB;
CREATE INDEX ix_att_audit_batch_date ON attendance_audit_logs (batch_id, attendance_date);
CREATE INDEX ix_att_audit_learner_date ON attendance_audit_logs (learner_id, attendance_date);
