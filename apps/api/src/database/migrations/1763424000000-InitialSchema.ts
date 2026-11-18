import { MigrationInterface, QueryRunner } from 'typeorm';

export class InitialSchema1763424000000 implements MigrationInterface {
  name = 'InitialSchema1763424000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE roles (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        code varchar(40) NOT NULL UNIQUE,
        name varchar(120) NOT NULL
      );
      CREATE TABLE users (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        employee_code varchar(30) NOT NULL UNIQUE,
        name varchar(120) NOT NULL,
        username varchar(80) NOT NULL UNIQUE,
        password_hash text NOT NULL,
        active boolean NOT NULL DEFAULT true,
        created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE TABLE user_roles (
        user_id bigint NOT NULL REFERENCES users(id),
        role_id bigint NOT NULL REFERENCES roles(id),
        PRIMARY KEY (user_id, role_id)
      );
      CREATE TABLE auth_sessions (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        user_id bigint NOT NULL REFERENCES users(id),
        refresh_token_hash text NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        expires_at timestamptz NOT NULL,
        revoked_at timestamptz,
        CHECK (expires_at > created_at)
      );

      CREATE TABLE assets (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        code varchar(30) NOT NULL UNIQUE,
        name varchar(150) NOT NULL,
        location varchar(150) NOT NULL,
        operating_since date,
        operating_hours numeric(14,2) NOT NULL DEFAULT 0 CHECK (operating_hours >= 0),
        status varchar(20) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','STOPPED','RETIRED')),
        owner_id bigint REFERENCES users(id),
        created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE TABLE failure_modes (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        asset_id bigint NOT NULL REFERENCES assets(id),
        description varchar(250) NOT NULL,
        cause varchar(250),
        consequence varchar(300),
        active boolean NOT NULL DEFAULT true
      );
      CREATE INDEX ix_failure_modes_asset ON failure_modes(asset_id);
      CREATE TABLE readings (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        asset_id bigint NOT NULL REFERENCES assets(id),
        parameter varchar(40) NOT NULL,
        value numeric(18,6) NOT NULL,
        unit varchar(20) NOT NULL,
        measured_at timestamptz NOT NULL,
        source varchar(40) NOT NULL,
        quality varchar(20) NOT NULL CHECK (quality IN ('VALID','SUSPECT','REJECTED')),
        confirmed_by bigint REFERENCES users(id),
        recorded_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX ix_readings_asset_time ON readings(asset_id, measured_at DESC);
      CREATE TABLE incidents (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        failure_mode_id bigint NOT NULL REFERENCES failure_modes(id),
        started_at timestamptz NOT NULL,
        restored_at timestamptz,
        confirmed_loss_vnd numeric(18,2) CHECK (confirmed_loss_vnd >= 0),
        description text NOT NULL,
        reported_by bigint REFERENCES users(id),
        CHECK (restored_at IS NULL OR restored_at >= started_at)
      );
      CREATE INDEX ix_incidents_mode_time ON incidents(failure_mode_id, started_at DESC);

      CREATE TABLE rule_sets (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        version varchar(30) NOT NULL UNIQUE,
        effective_from timestamptz,
        horizon_days integer NOT NULL DEFAULT 30 CHECK (horizon_days > 0),
        classification_config jsonb NOT NULL,
        approved_by bigint REFERENCES users(id),
        approved_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now(),
        CHECK ((approved_by IS NULL) = (approved_at IS NULL))
      );
      CREATE TABLE risk_criteria (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        rule_set_id bigint NOT NULL REFERENCES rule_sets(id),
        code varchar(20) NOT NULL,
        name varchar(120) NOT NULL,
        criterion_group varchar(10) NOT NULL CHECK (criterion_group IN ('L','C')),
        scale_definition jsonb NOT NULL,
        UNIQUE (rule_set_id, code),
        UNIQUE (id, rule_set_id)
      );
      CREATE TABLE risk_assessments (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        failure_mode_id bigint NOT NULL REFERENCES failure_modes(id),
        rule_set_id bigint NOT NULL REFERENCES rule_sets(id),
        data_cutoff_at timestamptz NOT NULL,
        assessor_id bigint REFERENCES users(id),
        l smallint CHECK (l BETWEEN 1 AND 5),
        c smallint CHECK (c BETWEEN 1 AND 5),
        r smallint CHECK (r BETWEEN 1 AND 25),
        base_level varchar(20),
        final_priority varchar(20),
        safety_override boolean NOT NULL DEFAULT false,
        confidence varchar(10) CHECK (confidence IN ('LOW','MEDIUM','HIGH')),
        status varchar(25) NOT NULL CHECK (status IN ('WAITING_DATA','DRAFT','CONFIRMED','SUPERSEDED','EMERGENCY_ESCALATED')),
        previous_id bigint REFERENCES risk_assessments(id),
        created_at timestamptz NOT NULL DEFAULT now(),
        CHECK (r IS NULL OR r = l * c),
        CHECK (status <> 'CONFIRMED' OR (l IS NOT NULL AND c IS NOT NULL AND r IS NOT NULL AND assessor_id IS NOT NULL))
      );
      CREATE INDEX ix_assessments_mode_cutoff ON risk_assessments(failure_mode_id, data_cutoff_at DESC);
      CREATE TABLE assessment_scores (
        assessment_id bigint NOT NULL REFERENCES risk_assessments(id),
        criterion_id bigint NOT NULL REFERENCES risk_criteria(id),
        score smallint NOT NULL CHECK (score BETWEEN 1 AND 5),
        evidence text NOT NULL,
        confidence varchar(10) NOT NULL CHECK (confidence IN ('LOW','MEDIUM','HIGH')),
        PRIMARY KEY (assessment_id, criterion_id)
      );
      CREATE TABLE assessment_sources (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        assessment_id bigint NOT NULL REFERENCES risk_assessments(id),
        source_type varchar(30) NOT NULL CHECK (source_type IN ('READING','INCIDENT','WORK_ORDER','MANUAL')),
        source_id bigint,
        source_note text,
        captured_at timestamptz NOT NULL,
        CHECK (source_id IS NOT NULL OR source_note IS NOT NULL)
      );

      CREATE TABLE skills (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        code varchar(30) NOT NULL UNIQUE,
        name varchar(120) NOT NULL
      );
      CREATE TABLE user_skills (
        user_id bigint NOT NULL REFERENCES users(id),
        skill_id bigint NOT NULL REFERENCES skills(id),
        valid_until date,
        PRIMARY KEY (user_id, skill_id)
      );
      CREATE TABLE technician_availability (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        user_id bigint NOT NULL REFERENCES users(id),
        start_at timestamptz NOT NULL,
        end_at timestamptz NOT NULL,
        available_hours numeric(10,2) NOT NULL CHECK (available_hours >= 0),
        CHECK (end_at > start_at)
      );
      CREATE INDEX ix_availability_user_window ON technician_availability(user_id, start_at, end_at);
      CREATE TABLE materials (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        code varchar(30) NOT NULL UNIQUE,
        name varchar(150) NOT NULL,
        unit varchar(20) NOT NULL,
        reference_price numeric(18,2) CHECK (reference_price >= 0),
        active boolean NOT NULL DEFAULT true
      );
      CREATE TABLE stock_movements (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        material_id bigint NOT NULL REFERENCES materials(id),
        quantity_delta numeric(14,3) NOT NULL CHECK (quantity_delta <> 0),
        reason varchar(40) NOT NULL,
        reference_type varchar(30),
        reference_id bigint,
        occurred_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX ix_stock_movements_material_time ON stock_movements(material_id, occurred_at DESC);
      CREATE TABLE maintenance_windows (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        asset_id bigint NOT NULL REFERENCES assets(id),
        start_at timestamptz NOT NULL,
        end_at timestamptz NOT NULL,
        approved_by bigint REFERENCES users(id),
        CHECK (end_at > start_at)
      );
      CREATE INDEX ix_maintenance_windows_asset_time ON maintenance_windows(asset_id, start_at);

      CREATE TABLE maintenance_options (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        assessment_id bigint NOT NULL REFERENCES risk_assessments(id),
        name varchar(150) NOT NULL,
        option_type varchar(40) NOT NULL,
        planned_cost_vnd numeric(18,2) NOT NULL DEFAULT 0 CHECK (planned_cost_vnd >= 0),
        downtime_cost_vnd numeric(18,2) NOT NULL DEFAULT 0 CHECK (downtime_cost_vnd >= 0),
        probability_before numeric(7,6) CHECK (probability_before BETWEEN 0 AND 1),
        probability_after numeric(7,6) CHECK (probability_after BETWEEN 0 AND 1),
        failure_loss_vnd numeric(18,2) CHECK (failure_loss_vnd >= 0),
        residual_l smallint CHECK (residual_l BETWEEN 1 AND 5),
        residual_c smallint CHECK (residual_c BETWEEN 1 AND 5),
        labour_hours numeric(10,2) NOT NULL DEFAULT 0 CHECK (labour_hours >= 0),
        downtime_hours numeric(10,2) NOT NULL DEFAULT 0 CHECK (downtime_hours >= 0),
        feasibility_status varchar(25) NOT NULL DEFAULT 'UNCHECKED' CHECK (feasibility_status IN ('UNCHECKED','FEASIBLE','INFEASIBLE','ESCALATED')),
        assumptions jsonb NOT NULL DEFAULT '{}'::jsonb,
        created_at timestamptz NOT NULL DEFAULT now(),
        CHECK ((probability_before IS NULL) = (probability_after IS NULL))
      );
      CREATE TABLE option_requirements (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        option_id bigint NOT NULL REFERENCES maintenance_options(id),
        skill_id bigint REFERENCES skills(id),
        material_id bigint REFERENCES materials(id),
        quantity numeric(14,3) NOT NULL CHECK (quantity > 0),
        CHECK ((skill_id IS NULL) <> (material_id IS NULL))
      );

      CREATE TABLE maintenance_requests (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        code varchar(30) NOT NULL UNIQUE,
        asset_id bigint NOT NULL REFERENCES assets(id),
        created_by bigint NOT NULL REFERENCES users(id),
        description text NOT NULL,
        due_at timestamptz,
        status varchar(30) NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','SUBMITTED','ASSESSING','PENDING_APPROVAL','APPROVED','IN_PROGRESS','PENDING_ACCEPTANCE','CLOSED','CANCELLED')),
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX ix_requests_status_due ON maintenance_requests(status, due_at);
      CREATE TABLE request_versions (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        request_id bigint NOT NULL REFERENCES maintenance_requests(id),
        version_no integer NOT NULL CHECK (version_no > 0),
        selected_option_id bigint REFERENCES maintenance_options(id),
        proposed_start timestamptz,
        proposed_end timestamptz,
        frozen_assumptions jsonb NOT NULL DEFAULT '{}'::jsonb,
        created_by bigint NOT NULL REFERENCES users(id),
        created_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE (request_id, version_no),
        CHECK (proposed_end IS NULL OR (proposed_start IS NOT NULL AND proposed_end > proposed_start))
      );
      CREATE TABLE approvals (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        request_version_id bigint NOT NULL REFERENCES request_versions(id),
        approver_id bigint NOT NULL REFERENCES users(id),
        approval_level varchar(30) NOT NULL,
        outcome varchar(20) NOT NULL CHECK (outcome IN ('APPROVED','RETURNED','REJECTED')),
        reason text,
        decided_at timestamptz NOT NULL DEFAULT now(),
        risk_acceptance_until timestamptz,
        CHECK (outcome = 'APPROVED' OR nullif(trim(reason), '') IS NOT NULL)
      );
      CREATE UNIQUE INDEX ux_approvals_one_approval_per_level_version
        ON approvals(request_version_id, approval_level) WHERE outcome = 'APPROVED';
      CREATE TABLE work_orders (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        approved_request_version_id bigint NOT NULL REFERENCES request_versions(id),
        started_at timestamptz,
        ended_at timestamptz,
        work_description text,
        actual_labour_cost_vnd numeric(18,2) NOT NULL DEFAULT 0 CHECK (actual_labour_cost_vnd >= 0),
        actual_other_cost_vnd numeric(18,2) NOT NULL DEFAULT 0 CHECK (actual_other_cost_vnd >= 0),
        actual_downtime_hours numeric(10,2) NOT NULL DEFAULT 0 CHECK (actual_downtime_hours >= 0),
        status varchar(25) NOT NULL DEFAULT 'PLANNED' CHECK (status IN ('PLANNED','IN_PROGRESS','PENDING_ACCEPTANCE','ACCEPTED','REWORK_REQUIRED','CANCELLED')),
        CHECK (ended_at IS NULL OR (started_at IS NOT NULL AND ended_at >= started_at))
      );
      CREATE TABLE assignments (
        work_order_id bigint NOT NULL REFERENCES work_orders(id),
        user_id bigint NOT NULL REFERENCES users(id),
        work_role varchar(80) NOT NULL,
        planned_hours numeric(10,2) NOT NULL CHECK (planned_hours >= 0),
        actual_hours numeric(10,2) CHECK (actual_hours >= 0),
        PRIMARY KEY (work_order_id, user_id)
      );
      CREATE TABLE material_reservations (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        work_order_id bigint NOT NULL REFERENCES work_orders(id),
        material_id bigint NOT NULL REFERENCES materials(id),
        quantity numeric(14,3) NOT NULL CHECK (quantity > 0),
        status varchar(20) NOT NULL CHECK (status IN ('ACTIVE','RELEASED','CONSUMED')),
        UNIQUE (work_order_id, material_id)
      );
      CREATE TABLE material_usage (
        work_order_id bigint NOT NULL REFERENCES work_orders(id),
        material_id bigint NOT NULL REFERENCES materials(id),
        quantity numeric(14,3) NOT NULL CHECK (quantity > 0),
        actual_unit_price_vnd numeric(18,2) NOT NULL CHECK (actual_unit_price_vnd >= 0),
        PRIMARY KEY (work_order_id, material_id)
      );
      CREATE TABLE acceptances (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        work_order_id bigint NOT NULL REFERENCES work_orders(id),
        outcome varchar(20) NOT NULL CHECK (outcome IN ('PASSED','FAILED')),
        evidence text NOT NULL,
        accepted_by bigint NOT NULL REFERENCES users(id),
        post_assessment_id bigint REFERENCES risk_assessments(id),
        accepted_at timestamptz NOT NULL DEFAULT now()
      );

      CREATE TABLE alerts (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        asset_id bigint NOT NULL REFERENCES assets(id),
        assessment_id bigint REFERENCES risk_assessments(id),
        severity varchar(20) NOT NULL CHECK (severity IN ('INFO','HIGH','URGENT')),
        status varchar(20) NOT NULL DEFAULT 'NEW' CHECK (status IN ('NEW','ACKNOWLEDGED','IN_PROGRESS','CLOSED')),
        message text NOT NULL,
        assigned_to bigint REFERENCES users(id),
        detected_at timestamptz NOT NULL DEFAULT now(),
        acknowledged_at timestamptz,
        closed_at timestamptz
      );
      CREATE INDEX ix_alerts_status_detected ON alerts(status, detected_at DESC);
      CREATE TABLE audit_events (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        actor_id bigint REFERENCES users(id),
        entity_type varchar(50) NOT NULL,
        entity_id varchar(50) NOT NULL,
        action varchar(40) NOT NULL,
        before_data jsonb,
        after_data jsonb,
        occurred_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX ix_audit_entity_time ON audit_events(entity_type, entity_id, occurred_at DESC);
      CREATE TABLE import_batches (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        import_type varchar(30) NOT NULL,
        filename varchar(255) NOT NULL,
        status varchar(20) NOT NULL CHECK (status IN ('VALIDATING','READY','REJECTED','IMPORTED')),
        created_by bigint NOT NULL REFERENCES users(id),
        created_at timestamptz NOT NULL DEFAULT now(),
        imported_at timestamptz
      );
      CREATE TABLE import_rows (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        batch_id bigint NOT NULL REFERENCES import_batches(id),
        row_no integer NOT NULL CHECK (row_no > 0),
        raw_data jsonb NOT NULL,
        validation_errors jsonb NOT NULL DEFAULT '[]'::jsonb,
        UNIQUE (batch_id, row_no)
      );
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP TABLE import_rows, import_batches, audit_events, alerts, acceptances,
        material_usage, material_reservations, assignments, work_orders, approvals,
        request_versions, maintenance_requests, option_requirements, maintenance_options,
        maintenance_windows, stock_movements, materials, technician_availability,
        user_skills, skills, assessment_sources, assessment_scores, risk_assessments,
        risk_criteria, rule_sets, incidents, readings, failure_modes, assets,
        auth_sessions, user_roles, users, roles;
    `);
  }
}
