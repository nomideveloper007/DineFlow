export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.2";
  };
  public: {
    Tables: {
      demo_requests: {
        Row: {
          branch_count: number;
          city: string;
          created_at: string;
          email: string;
          id: string;
          message: string | null;
          owner_name: string;
          phone: string;
          restaurant_name: string;
          source: string;
          status: string;
        };
        ComputedFields: never;
        Insert: {
          branch_count?: number;
          city: string;
          created_at?: string;
          email: string;
          id?: string;
          message?: string | null;
          owner_name: string;
          phone: string;
          restaurant_name: string;
          source?: string;
          status?: string;
        };
        Update: {
          branch_count?: number;
          city?: string;
          created_at?: string;
          email?: string;
          id?: string;
          message?: string | null;
          owner_name?: string;
          phone?: string;
          restaurant_name?: string;
          source?: string;
          status?: string;
        };
        Relationships: [];
      };
      audit_logs: {
        Row: {
          action: string;
          actor_id: string | null;
          created_at: string;
          entity_id: string | null;
          entity_type: string;
          id: string;
          metadata: NonNullable<Json>;
          restaurant_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          actor_id?: string | null;
          created_at?: string;
          entity_id?: string | null;
          entity_type: string;
          id?: string;
          metadata?: NonNullable<Json>;
          restaurant_id?: string | null;
        };
        Update: {
          action?: string;
          actor_id?: string | null;
          created_at?: string;
          entity_id?: string | null;
          entity_type?: string;
          id?: string;
          metadata?: NonNullable<Json>;
          restaurant_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "audit_logs_restaurant_id_fkey";
            columns: ["restaurant_id"];
            isOneToOne: false;
            referencedRelation: "restaurants";
            referencedColumns: ["id"];
          },
        ];
      };
      branch_menu_item_availability: {
        Row: {
          branch_id: string;
          id: string;
          is_available: boolean;
          menu_item_id: string;
          restaurant_id: string;
          unavailable_reason: string | null;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          branch_id: string;
          id?: string;
          is_available?: boolean;
          menu_item_id: string;
          restaurant_id: string;
          unavailable_reason?: string | null;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          branch_id?: string;
          id?: string;
          is_available?: boolean;
          menu_item_id?: string;
          restaurant_id?: string;
          unavailable_reason?: string | null;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [];
      };
      item_variants: {
        Row: {
          archived_at: string | null;
          created_at: string;
          id: string;
          is_active: boolean;
          menu_item_id: string;
          name: string;
          price: number;
          restaurant_id: string;
          sku: string | null;
          sort_order: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          archived_at?: string | null;
          created_at?: string;
          id?: string;
          is_active?: boolean;
          menu_item_id: string;
          name: string;
          price: number;
          restaurant_id: string;
          sku?: string | null;
          sort_order?: number;
          updated_at?: string;
        };
        Update: {
          archived_at?: string | null;
          created_at?: string;
          id?: string;
          is_active?: boolean;
          menu_item_id?: string;
          name?: string;
          price?: number;
          restaurant_id?: string;
          sku?: string | null;
          sort_order?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      menu_categories: {
        Row: {
          archived_at: string | null;
          created_at: string;
          description: string | null;
          id: string;
          image_url: string | null;
          is_active: boolean;
          name: string;
          restaurant_id: string;
          sort_order: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          archived_at?: string | null;
          created_at?: string;
          description?: string | null;
          id?: string;
          image_url?: string | null;
          is_active?: boolean;
          name: string;
          restaurant_id: string;
          sort_order?: number;
          updated_at?: string;
        };
        Update: {
          archived_at?: string | null;
          created_at?: string;
          description?: string | null;
          id?: string;
          image_url?: string | null;
          is_active?: boolean;
          name?: string;
          restaurant_id?: string;
          sort_order?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      menu_item_modifier_groups: {
        Row: {
          created_at: string;
          id: string;
          menu_item_id: string;
          modifier_group_id: string;
          restaurant_id: string;
          sort_order: number;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          menu_item_id: string;
          modifier_group_id: string;
          restaurant_id: string;
          sort_order?: number;
        };
        Update: {
          created_at?: string;
          id?: string;
          menu_item_id?: string;
          modifier_group_id?: string;
          restaurant_id?: string;
          sort_order?: number;
        };
        Relationships: [];
      };
      menu_items: {
        Row: {
          archived_at: string | null;
          base_price: number;
          category_id: string;
          created_at: string;
          description: string | null;
          dietary_labels: string[];
          id: string;
          image_url: string | null;
          is_active: boolean;
          name: string;
          preparation_time_minutes: number;
          pricing_mode: string;
          restaurant_id: string;
          short_description: string | null;
          sort_order: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          archived_at?: string | null;
          base_price?: number;
          category_id: string;
          created_at?: string;
          description?: string | null;
          dietary_labels?: string[];
          id?: string;
          image_url?: string | null;
          is_active?: boolean;
          name: string;
          preparation_time_minutes?: number;
          pricing_mode?: string;
          restaurant_id: string;
          short_description?: string | null;
          sort_order?: number;
          updated_at?: string;
        };
        Update: {
          archived_at?: string | null;
          base_price?: number;
          category_id?: string;
          created_at?: string;
          description?: string | null;
          dietary_labels?: string[];
          id?: string;
          image_url?: string | null;
          is_active?: boolean;
          name?: string;
          preparation_time_minutes?: number;
          pricing_mode?: string;
          restaurant_id?: string;
          short_description?: string | null;
          sort_order?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      modifier_groups: {
        Row: {
          archived_at: string | null;
          created_at: string;
          id: string;
          is_active: boolean;
          is_required: boolean;
          max_selections: number;
          min_selections: number;
          name: string;
          restaurant_id: string;
          selection_type: string;
          sort_order: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          archived_at?: string | null;
          created_at?: string;
          id?: string;
          is_active?: boolean;
          is_required?: boolean;
          max_selections?: number;
          min_selections?: number;
          name: string;
          restaurant_id: string;
          selection_type?: string;
          sort_order?: number;
          updated_at?: string;
        };
        Update: {
          archived_at?: string | null;
          created_at?: string;
          id?: string;
          is_active?: boolean;
          is_required?: boolean;
          max_selections?: number;
          min_selections?: number;
          name?: string;
          restaurant_id?: string;
          selection_type?: string;
          sort_order?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      modifier_options: {
        Row: {
          additional_price: number;
          created_at: string;
          id: string;
          is_active: boolean;
          modifier_group_id: string;
          name: string;
          restaurant_id: string;
          sort_order: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          additional_price?: number;
          created_at?: string;
          id?: string;
          is_active?: boolean;
          modifier_group_id: string;
          name: string;
          restaurant_id: string;
          sort_order?: number;
          updated_at?: string;
        };
        Update: {
          additional_price?: number;
          created_at?: string;
          id?: string;
          is_active?: boolean;
          modifier_group_id?: string;
          name?: string;
          restaurant_id?: string;
          sort_order?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      branches: {
        Row: {
          address: string | null;
          created_at: string;
          geofence_radius_m: number;
          id: string;
          latitude: number;
          longitude: number;
          name: string;
          ordering_enabled: boolean;
          restaurant_id: string;
          status: string;
          timezone: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          address?: string | null;
          created_at?: string;
          geofence_radius_m?: number;
          id?: string;
          latitude: number;
          longitude: number;
          name: string;
          ordering_enabled?: boolean;
          restaurant_id: string;
          status?: string;
          timezone?: string;
          updated_at?: string;
        };
        Update: {
          address?: string | null;
          created_at?: string;
          geofence_radius_m?: number;
          id?: string;
          latitude?: number;
          longitude?: number;
          name?: string;
          ordering_enabled?: boolean;
          restaurant_id?: string;
          status?: string;
          timezone?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "branches_restaurant_id_fkey";
            columns: ["restaurant_id"];
            isOneToOne: false;
            referencedRelation: "restaurants";
            referencedColumns: ["id"];
          },
        ];
      };
      customer_sessions: {
        Row: {
          approved_at: string | null;
          approved_by: string | null;
          branch_id: string;
          client_fingerprint_hash: string | null;
          created_at: string;
          decision_note: string | null;
          expires_at: string;
          id: string;
          ip_hash: string | null;
          last_activity_at: string;
          qr_token_id: string;
          rejected_at: string | null;
          rejected_by: string | null;
          restaurant_id: string;
          risk_reasons: NonNullable<Json>;
          risk_score: number;
          session_token_hash: string;
          status: string;
          table_id: string;
          user_agent: string | null;
          verification_status: string;
        };
        ComputedFields: never;
        Insert: {
          approved_at?: string | null;
          approved_by?: string | null;
          branch_id: string;
          client_fingerprint_hash?: string | null;
          created_at?: string;
          decision_note?: string | null;
          expires_at: string;
          id?: string;
          ip_hash?: string | null;
          last_activity_at?: string;
          qr_token_id: string;
          rejected_at?: string | null;
          rejected_by?: string | null;
          restaurant_id: string;
          risk_reasons?: NonNullable<Json>;
          risk_score?: number;
          session_token_hash: string;
          status?: string;
          table_id: string;
          user_agent?: string | null;
          verification_status?: string;
        };
        Update: {
          approved_at?: string | null;
          approved_by?: string | null;
          branch_id?: string;
          client_fingerprint_hash?: string | null;
          created_at?: string;
          decision_note?: string | null;
          expires_at?: string;
          id?: string;
          ip_hash?: string | null;
          last_activity_at?: string;
          qr_token_id?: string;
          rejected_at?: string | null;
          rejected_by?: string | null;
          restaurant_id?: string;
          risk_reasons?: NonNullable<Json>;
          risk_score?: number;
          session_token_hash?: string;
          status?: string;
          table_id?: string;
          user_agent?: string | null;
          verification_status?: string;
        };
        Relationships: [];
      };
      qr_tokens: {
        Row: {
          branch_id: string;
          created_at: string;
          created_by: string;
          expires_at: string | null;
          id: string;
          restaurant_id: string;
          revoked_at: string | null;
          revoked_by: string | null;
          status: string;
          table_id: string;
          token_hash: string;
        };
        ComputedFields: never;
        Insert: {
          branch_id: string;
          created_at?: string;
          created_by: string;
          expires_at?: string | null;
          id?: string;
          restaurant_id: string;
          revoked_at?: string | null;
          revoked_by?: string | null;
          status?: string;
          table_id: string;
          token_hash: string;
        };
        Update: {
          branch_id?: string;
          created_at?: string;
          created_by?: string;
          expires_at?: string | null;
          id?: string;
          restaurant_id?: string;
          revoked_at?: string | null;
          revoked_by?: string | null;
          status?: string;
          table_id?: string;
          token_hash?: string;
        };
        Relationships: [];
      };
      restaurant_staff: {
        Row: {
          created_at: string;
          created_by: string | null;
          email: string;
          full_name: string;
          id: string;
          must_change_password: boolean;
          restaurant_id: string;
          staff_role: string;
          status: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          email: string;
          full_name: string;
          id?: string;
          must_change_password?: boolean;
          restaurant_id: string;
          staff_role: string;
          status?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          email?: string;
          full_name?: string;
          id?: string;
          must_change_password?: boolean;
          restaurant_id?: string;
          staff_role?: string;
          status?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      staff_activity_logs: {
        Row: {
          action: string;
          actor_id: string | null;
          branch_id: string | null;
          created_at: string;
          entity_id: string | null;
          entity_type: string;
          id: string;
          metadata: Json;
          restaurant_id: string;
          staff_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          actor_id?: string | null;
          branch_id?: string | null;
          created_at?: string;
          entity_id?: string | null;
          entity_type: string;
          id?: string;
          metadata?: Json;
          restaurant_id: string;
          staff_id?: string | null;
        };
        Update: {
          action?: string;
          actor_id?: string | null;
          branch_id?: string | null;
          created_at?: string;
          entity_id?: string | null;
          entity_type?: string;
          id?: string;
          metadata?: Json;
          restaurant_id?: string;
          staff_id?: string | null;
        };
        Relationships: [];
      };
      staff_branch_access: {
        Row: {
          branch_id: string;
          created_at: string;
          id: string;
          restaurant_id: string;
          staff_id: string;
        };
        ComputedFields: never;
        Insert: {
          branch_id: string;
          created_at?: string;
          id?: string;
          restaurant_id: string;
          staff_id: string;
        };
        Update: {
          branch_id?: string;
          created_at?: string;
          id?: string;
          restaurant_id?: string;
          staff_id?: string;
        };
        Relationships: [];
      };
      staff_invitations: {
        Row: {
          accepted_at: string | null;
          branch_id: string;
          created_at: string;
          created_by: string | null;
          email: string;
          expires_at: string;
          id: string;
          restaurant_id: string;
          revoked_at: string | null;
          staff_role: string;
          token_hash: string;
        };
        ComputedFields: never;
        Insert: {
          accepted_at?: string | null;
          branch_id: string;
          created_at?: string;
          created_by?: string | null;
          email: string;
          expires_at: string;
          id?: string;
          restaurant_id: string;
          revoked_at?: string | null;
          staff_role: string;
          token_hash: string;
        };
        Update: {
          accepted_at?: string | null;
          branch_id?: string;
          created_at?: string;
          created_by?: string | null;
          email?: string;
          expires_at?: string;
          id?: string;
          restaurant_id?: string;
          revoked_at?: string | null;
          staff_role?: string;
          token_hash?: string;
        };
        Relationships: [];
      };
      staff_table_assignments: {
        Row: {
          assigned_at: string;
          assigned_by: string | null;
          branch_id: string;
          id: string;
          is_primary: boolean;
          restaurant_id: string;
          staff_id: string;
          status: string;
          table_id: string;
          unassigned_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          assigned_at?: string;
          assigned_by?: string | null;
          branch_id: string;
          id?: string;
          is_primary?: boolean;
          restaurant_id: string;
          staff_id: string;
          status?: string;
          table_id: string;
          unassigned_at?: string | null;
        };
        Update: {
          assigned_at?: string;
          assigned_by?: string | null;
          branch_id?: string;
          id?: string;
          is_primary?: boolean;
          restaurant_id?: string;
          staff_id?: string;
          status?: string;
          table_id?: string;
          unassigned_at?: string | null;
        };
        Relationships: [];
      };
      restaurant_subscriptions: {
        Row: {
          assigned_by: string | null;
          billing_cycle: string;
          cancel_reason: string | null;
          cancelled_at: string | null;
          created_at: string;
          current_period_end: string;
          current_period_start: string;
          grace_period_ends_at: string | null;
          id: string;
          plan_id: string;
          restaurant_id: string;
          status: string;
          trial_ends_at: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          assigned_by?: string | null;
          billing_cycle?: string;
          cancel_reason?: string | null;
          cancelled_at?: string | null;
          created_at?: string;
          current_period_end: string;
          current_period_start?: string;
          grace_period_ends_at?: string | null;
          id?: string;
          plan_id: string;
          restaurant_id: string;
          status?: string;
          trial_ends_at?: string | null;
          updated_at?: string;
        };
        Update: {
          assigned_by?: string | null;
          billing_cycle?: string;
          cancel_reason?: string | null;
          cancelled_at?: string | null;
          created_at?: string;
          current_period_end?: string;
          current_period_start?: string;
          grace_period_ends_at?: string | null;
          id?: string;
          plan_id?: string;
          restaurant_id?: string;
          status?: string;
          trial_ends_at?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      restaurant_tables: {
        Row: {
          branch_id: string;
          capacity: number;
          created_at: string;
          display_name: string;
          id: string;
          restaurant_id: string;
          status: string;
          table_number: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          branch_id: string;
          capacity?: number;
          created_at?: string;
          display_name: string;
          id?: string;
          restaurant_id: string;
          status?: string;
          table_number: string;
          updated_at?: string;
        };
        Update: {
          branch_id?: string;
          capacity?: number;
          created_at?: string;
          display_name?: string;
          id?: string;
          restaurant_id?: string;
          status?: string;
          table_number?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      security_events: {
        Row: {
          branch_id: string | null;
          created_at: string;
          event_type: string;
          id: string;
          ip_hash: string | null;
          metadata: NonNullable<Json>;
          restaurant_id: string | null;
          session_id: string | null;
          severity: string;
          table_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          branch_id?: string | null;
          created_at?: string;
          event_type: string;
          id?: string;
          ip_hash?: string | null;
          metadata?: NonNullable<Json>;
          restaurant_id?: string | null;
          session_id?: string | null;
          severity: string;
          table_id?: string | null;
        };
        Update: {
          branch_id?: string | null;
          created_at?: string;
          event_type?: string;
          id?: string;
          ip_hash?: string | null;
          metadata?: NonNullable<Json>;
          restaurant_id?: string | null;
          session_id?: string | null;
          severity?: string;
          table_id?: string | null;
        };
        Relationships: [];
      };
      session_verifications: {
        Row: {
          accuracy_m: number | null;
          attempt_number: number;
          branch_id: string;
          created_at: string;
          distance_m: number | null;
          geofence_radius_m: number;
          gps_status: string;
          id: string;
          latitude: number | null;
          longitude: number | null;
          metadata: NonNullable<Json>;
          restaurant_id: string;
          result: string;
          risk_reasons: NonNullable<Json>;
          risk_score: number;
          session_id: string;
        };
        ComputedFields: never;
        Insert: {
          accuracy_m?: number | null;
          attempt_number?: number;
          branch_id: string;
          created_at?: string;
          distance_m?: number | null;
          geofence_radius_m: number;
          gps_status: string;
          id?: string;
          latitude?: number | null;
          longitude?: number | null;
          metadata?: NonNullable<Json>;
          restaurant_id: string;
          result: string;
          risk_reasons?: NonNullable<Json>;
          risk_score?: number;
          session_id: string;
        };
        Update: {
          accuracy_m?: number | null;
          attempt_number?: number;
          branch_id?: string;
          created_at?: string;
          distance_m?: number | null;
          geofence_radius_m?: number;
          gps_status?: string;
          id?: string;
          latitude?: number | null;
          longitude?: number | null;
          metadata?: NonNullable<Json>;
          restaurant_id?: string;
          result?: string;
          risk_reasons?: NonNullable<Json>;
          risk_score?: number;
          session_id?: string;
        };
        Relationships: [];
      };
      table_session_events: {
        Row: {
          actor_id: string | null;
          branch_id: string;
          created_at: string;
          event_type: string;
          id: string;
          metadata: NonNullable<Json>;
          restaurant_id: string;
          session_id: string | null;
          table_id: string;
        };
        ComputedFields: never;
        Insert: {
          actor_id?: string | null;
          branch_id: string;
          created_at?: string;
          event_type: string;
          id?: string;
          metadata?: NonNullable<Json>;
          restaurant_id: string;
          session_id?: string | null;
          table_id: string;
        };
        Update: {
          actor_id?: string | null;
          branch_id?: string;
          created_at?: string;
          event_type?: string;
          id?: string;
          metadata?: NonNullable<Json>;
          restaurant_id?: string;
          session_id?: string | null;
          table_id?: string;
        };
        Relationships: [];
      };
      payments: {
        Row: {
          amount: number;
          amount_received: number;
          branch_id: string;
          change_amount: number;
          created_at: string;
          id: string;
          idempotency_key: string;
          order_id: string;
          payment_method: string;
          payment_status: string;
          receipt_number: string;
          received_at: string;
          received_by: string | null;
          refund_reason: string | null;
          refunded_amount: number;
          refunded_at: string | null;
          refunded_by: string | null;
          restaurant_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          amount: number;
          amount_received: number;
          branch_id: string;
          change_amount?: number;
          created_at?: string;
          id?: string;
          idempotency_key: string;
          order_id: string;
          payment_method: string;
          payment_status?: string;
          receipt_number: string;
          received_at?: string;
          received_by?: string | null;
          refund_reason?: string | null;
          refunded_amount?: number;
          refunded_at?: string | null;
          refunded_by?: string | null;
          restaurant_id: string;
          updated_at?: string;
        };
        Update: {
          amount?: number;
          amount_received?: number;
          branch_id?: string;
          change_amount?: number;
          created_at?: string;
          id?: string;
          idempotency_key?: string;
          order_id?: string;
          payment_method?: string;
          payment_status?: string;
          receipt_number?: string;
          received_at?: string;
          received_by?: string | null;
          refund_reason?: string | null;
          refunded_amount?: number;
          refunded_at?: string | null;
          refunded_by?: string | null;
          restaurant_id?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      payment_transactions: {
        Row: {
          amount: number;
          amount_received: number | null;
          branch_id: string;
          change_amount: number | null;
          created_at: string;
          id: string;
          order_id: string;
          payment_id: string;
          payment_method: string;
          performed_by: string | null;
          reason: string | null;
          restaurant_id: string;
          transaction_type: string;
        };
        ComputedFields: never;
        Insert: {
          amount: number;
          amount_received?: number | null;
          branch_id: string;
          change_amount?: number | null;
          created_at?: string;
          id?: string;
          order_id: string;
          payment_id: string;
          payment_method: string;
          performed_by?: string | null;
          reason?: string | null;
          restaurant_id: string;
          transaction_type: string;
        };
        Update: {
          amount?: number;
          amount_received?: number | null;
          branch_id?: string;
          change_amount?: number | null;
          created_at?: string;
          id?: string;
          order_id?: string;
          payment_id?: string;
          payment_method?: string;
          performed_by?: string | null;
          reason?: string | null;
          restaurant_id?: string;
          transaction_type?: string;
        };
        Relationships: [];
      };
      platform_admin_bootstrap: {
        Row: {
          consumed_at: string | null;
          consumed_user_id: string | null;
          email: string;
          id: number;
        };
        ComputedFields: never;
        Insert: {
          consumed_at?: string | null;
          consumed_user_id?: string | null;
          email: string;
          id?: number;
        };
        Update: {
          consumed_at?: string | null;
          consumed_user_id?: string | null;
          email?: string;
          id?: number;
        };
        Relationships: [];
      };
      platform_admins: {
        Row: {
          created_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      restaurant_invitations: {
        Row: {
          accepted_at: string | null;
          created_at: string;
          created_by: string;
          email: string;
          expires_at: string;
          id: string;
          restaurant_id: string;
          revoked_at: string | null;
          role: string;
          status: string;
          token_hash: string;
        };
        ComputedFields: never;
        Insert: {
          accepted_at?: string | null;
          created_at?: string;
          created_by: string;
          email: string;
          expires_at: string;
          id?: string;
          restaurant_id: string;
          revoked_at?: string | null;
          role: string;
          status?: string;
          token_hash: string;
        };
        Update: {
          accepted_at?: string | null;
          created_at?: string;
          created_by?: string;
          email?: string;
          expires_at?: string;
          id?: string;
          restaurant_id?: string;
          revoked_at?: string | null;
          role?: string;
          status?: string;
          token_hash?: string;
        };
        Relationships: [
          {
            foreignKeyName: "restaurant_invitations_restaurant_id_fkey";
            columns: ["restaurant_id"];
            isOneToOne: false;
            referencedRelation: "restaurants";
            referencedColumns: ["id"];
          },
        ];
      };
      restaurant_members: {
        Row: {
          created_at: string;
          id: string;
          restaurant_id: string;
          role: string;
          status: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          restaurant_id: string;
          role: string;
          status?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          restaurant_id?: string;
          role?: string;
          status?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "restaurant_members_restaurant_id_fkey";
            columns: ["restaurant_id"];
            isOneToOne: false;
            referencedRelation: "restaurants";
            referencedColumns: ["id"];
          },
        ];
      };
      restaurants: {
        Row: {
          address: string | null;
          created_at: string;
          created_by: string;
          email: string;
          id: string;
          logo_url: string | null;
          name: string;
          ordering_enabled: boolean;
          phone: string | null;
          service_charge_percent: number;
          slug: string;
          status: string;
          tax_rate_percent: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          address?: string | null;
          created_at?: string;
          created_by: string;
          email: string;
          id?: string;
          logo_url?: string | null;
          name: string;
          ordering_enabled?: boolean;
          phone?: string | null;
          service_charge_percent?: number;
          slug: string;
          status?: string;
          tax_rate_percent?: number;
          updated_at?: string;
        };
        Update: {
          address?: string | null;
          created_at?: string;
          created_by?: string;
          email?: string;
          id?: string;
          logo_url?: string | null;
          name?: string;
          ordering_enabled?: boolean;
          phone?: string | null;
          service_charge_percent?: number;
          slug?: string;
          status?: string;
          tax_rate_percent?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      order_status_history: {
        Row: {
          branch_id: string;
          changed_by: string | null;
          created_at: string;
          id: string;
          new_status: string;
          order_id: string;
          previous_status: string | null;
          reason: string | null;
          restaurant_id: string;
        };
        ComputedFields: never;
        Insert: {
          branch_id: string;
          changed_by?: string | null;
          created_at?: string;
          id?: string;
          new_status: string;
          order_id: string;
          previous_status?: string | null;
          reason?: string | null;
          restaurant_id: string;
        };
        Update: {
          branch_id?: string;
          changed_by?: string | null;
          created_at?: string;
          id?: string;
          new_status?: string;
          order_id?: string;
          previous_status?: string | null;
          reason?: string | null;
          restaurant_id?: string;
        };
        Relationships: [];
      };
      orders: {
        Row: {
          branch_id: string;
          created_at: string;
          customer_note: string | null;
          guest_session_id: string;
          id: string;
          idempotency_key: string;
          order_number: string;
          payment_method: string;
          payment_status: string;
          placed_at: string;
          restaurant_id: string;
          service_charge: number;
          status: string;
          subtotal: number;
          table_id: string;
          tax_amount: number;
          total_amount: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          branch_id: string;
          created_at?: string;
          customer_note?: string | null;
          guest_session_id: string;
          id?: string;
          idempotency_key: string;
          order_number: string;
          payment_method: string;
          payment_status?: string;
          placed_at?: string;
          restaurant_id: string;
          service_charge?: number;
          status?: string;
          subtotal: number;
          table_id: string;
          tax_amount?: number;
          total_amount: number;
          updated_at?: string;
        };
        Update: {
          branch_id?: string;
          created_at?: string;
          customer_note?: string | null;
          guest_session_id?: string;
          id?: string;
          idempotency_key?: string;
          order_number?: string;
          payment_method?: string;
          payment_status?: string;
          placed_at?: string;
          restaurant_id?: string;
          service_charge?: number;
          status?: string;
          subtotal?: number;
          table_id?: string;
          tax_amount?: number;
          total_amount?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      order_items: {
        Row: {
          base_unit_price: number;
          created_at: string;
          id: string;
          item_name_snapshot: string;
          line_total: number;
          menu_item_id: string;
          modifier_unit_total: number;
          order_id: string;
          pricing_mode_snapshot: string;
          quantity: number;
          restaurant_id: string;
          special_instructions: string | null;
          unit_price: number;
        };
        ComputedFields: never;
        Insert: {
          base_unit_price: number;
          created_at?: string;
          id?: string;
          item_name_snapshot: string;
          line_total: number;
          menu_item_id: string;
          modifier_unit_total?: number;
          order_id: string;
          pricing_mode_snapshot: string;
          quantity: number;
          restaurant_id: string;
          special_instructions?: string | null;
          unit_price: number;
        };
        Update: {
          base_unit_price?: number;
          created_at?: string;
          id?: string;
          item_name_snapshot?: string;
          line_total?: number;
          menu_item_id?: string;
          modifier_unit_total?: number;
          order_id?: string;
          pricing_mode_snapshot?: string;
          quantity?: number;
          restaurant_id?: string;
          special_instructions?: string | null;
          unit_price?: number;
        };
        Relationships: [];
      };
      order_item_variants: {
        Row: {
          created_at: string;
          id: string;
          item_variant_id: string;
          order_item_id: string;
          restaurant_id: string;
          unit_price_snapshot: number;
          variant_name_snapshot: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          item_variant_id: string;
          order_item_id: string;
          restaurant_id: string;
          unit_price_snapshot: number;
          variant_name_snapshot: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          item_variant_id?: string;
          order_item_id?: string;
          restaurant_id?: string;
          unit_price_snapshot?: number;
          variant_name_snapshot?: string;
        };
        Relationships: [];
      };
      order_item_modifiers: {
        Row: {
          additional_price_snapshot: number;
          created_at: string;
          group_name_snapshot: string;
          id: string;
          modifier_group_id: string;
          modifier_option_id: string;
          option_name_snapshot: string;
          order_item_id: string;
          restaurant_id: string;
        };
        ComputedFields: never;
        Insert: {
          additional_price_snapshot: number;
          created_at?: string;
          group_name_snapshot: string;
          id?: string;
          modifier_group_id: string;
          modifier_option_id: string;
          option_name_snapshot: string;
          order_item_id: string;
          restaurant_id: string;
        };
        Update: {
          additional_price_snapshot?: number;
          created_at?: string;
          group_name_snapshot?: string;
          id?: string;
          modifier_group_id?: string;
          modifier_option_id?: string;
          option_name_snapshot?: string;
          order_item_id?: string;
          restaurant_id?: string;
        };
        Relationships: [];
      };
      subscription_payments: {
        Row: {
          billing_cycle: string;
          created_at: string;
          id: string;
          idempotency_key: string;
          payment_method: string;
          payment_reference: string;
          plan_id: string;
          proof_note: string | null;
          rejection_reason: string | null;
          restaurant_id: string;
          reviewed_at: string | null;
          reviewed_by: string | null;
          status: string;
          submitted_amount_pkr: number;
          submitted_at: string;
          submitted_by: string | null;
          subscription_id: string;
          updated_at: string;
          verified_amount_pkr: number | null;
        };
        ComputedFields: never;
        Insert: {
          billing_cycle: string;
          created_at?: string;
          id?: string;
          idempotency_key: string;
          payment_method?: string;
          payment_reference: string;
          plan_id: string;
          proof_note?: string | null;
          rejection_reason?: string | null;
          restaurant_id: string;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          status?: string;
          submitted_amount_pkr: number;
          submitted_at?: string;
          submitted_by?: string | null;
          subscription_id: string;
          updated_at?: string;
          verified_amount_pkr?: number | null;
        };
        Update: {
          billing_cycle?: string;
          created_at?: string;
          id?: string;
          idempotency_key?: string;
          payment_method?: string;
          payment_reference?: string;
          plan_id?: string;
          proof_note?: string | null;
          rejection_reason?: string | null;
          restaurant_id?: string;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          status?: string;
          submitted_amount_pkr?: number;
          submitted_at?: string;
          submitted_by?: string | null;
          subscription_id?: string;
          updated_at?: string;
          verified_amount_pkr?: number | null;
        };
        Relationships: [];
      };
      subscription_plans: {
        Row: {
          code: string;
          created_at: string;
          description: string | null;
          features: Json;
          grace_period_days: number;
          id: string;
          is_active: boolean;
          max_branches: number;
          max_menu_items: number;
          max_staff: number;
          max_tables: number;
          monthly_price_pkr: number;
          name: string;
          trial_days: number;
          updated_at: string;
          yearly_price_pkr: number;
        };
        ComputedFields: never;
        Insert: {
          code: string;
          created_at?: string;
          description?: string | null;
          features?: Json;
          grace_period_days?: number;
          id?: string;
          is_active?: boolean;
          max_branches?: number;
          max_menu_items?: number;
          max_staff?: number;
          max_tables?: number;
          monthly_price_pkr: number;
          name: string;
          trial_days?: number;
          updated_at?: string;
          yearly_price_pkr: number;
        };
        Update: {
          code?: string;
          created_at?: string;
          description?: string | null;
          features?: Json;
          grace_period_days?: number;
          id?: string;
          is_active?: boolean;
          max_branches?: number;
          max_menu_items?: number;
          max_staff?: number;
          max_tables?: number;
          monthly_price_pkr?: number;
          name?: string;
          trial_days?: number;
          updated_at?: string;
          yearly_price_pkr?: number;
        };
        Relationships: [];
      };
      user_profiles: {
        Row: {
          created_at: string;
          full_name: string;
          id: string;
          phone: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          full_name?: string;
          id: string;
          phone?: string | null;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          full_name?: string;
          id?: string;
          phone?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      accept_restaurant_invitation: {
        Args: { p_token_hash: string };
        Returns: Json;
      };
      admin_create_restaurant: {
        Args: {
          p_actor_id: string;
          p_address: string;
          p_branch_address: string;
          p_branch_name: string;
          p_email: string;
          p_expires_at: string;
          p_geofence_radius_m: number;
          p_latitude: number;
          p_longitude: number;
          p_name: string;
          p_owner_email: string;
          p_phone: string;
          p_slug: string;
          p_timezone: string;
          p_token_hash: string;
        };
        Returns: Json;
      };
      admin_update_restaurant_status: {
        Args: { p_actor_id: string; p_restaurant_id: string; p_status: string };
        Returns: boolean;
      };
      claim_platform_admin_bootstrap: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      collect_cash_payment: {
        Args: {
          p_actor_id: string;
          p_amount_received: number;
          p_idempotency_key: string;
          p_order_id: string;
          p_payment_method: string;
          p_receipt_number: string;
          p_restaurant_id: string;
        };
        Returns: {
          deduplicated: boolean;
          payment_id: string;
        }[];
      };
      create_guest_order: {
        Args: {
          p_branch_id: string;
          p_customer_note: string | null;
          p_guest_session_id: string;
          p_idempotency_key: string;
          p_items: Json;
          p_order_number: string;
          p_payment_method: string;
          p_restaurant_id: string;
          p_service_charge: number;
          p_subtotal: number;
          p_table_id: string;
          p_tax_amount: number;
          p_total_amount: number;
        };
        Returns: {
          deduplicated: boolean;
          order_id: string;
        }[];
      };
      refund_cash_payment: {
        Args: {
          p_actor_id: string;
          p_payment_id: string;
          p_reason: string;
          p_refund_amount: number;
          p_restaurant_id: string;
        };
        Returns: {
          new_payment_status: string;
          payment_id: string;
          total_refunded: number;
        }[];
      };
      review_subscription_payment: {
        Args: {
          p_admin_id: string;
          p_decision: string;
          p_payment_id: string;
          p_rejection_reason?: string | null;
          p_verified_amount?: number | null;
        };
        Returns: {
          new_status: string;
          payment_id: string;
          subscription_id: string;
        }[];
      };
      transition_order_status: {
        Args: {
          p_actor_id: string;
          p_expected_current_status?: string | null;
          p_new_status: string;
          p_order_id: string;
          p_reason?: string | null;
          p_restaurant_id: string;
        };
        Returns: {
          new_status: string;
          order_id: string;
          previous_status: string;
          updated_at: string;
        }[];
      };
      create_manager_invitation: {
        Args: {
          p_actor_id: string;
          p_email: string;
          p_expires_at: string;
          p_restaurant_id: string;
          p_token_hash: string;
        };
        Returns: string;
      };
      get_restaurant_analytics: {
        Args: {
          p_branch_id?: string | null;
          p_end_at?: string;
          p_granularity?: string;
          p_prev_end_at?: string;
          p_prev_start_at?: string;
          p_restaurant_id: string;
          p_start_at?: string;
          p_timezone?: string;
        };
        Returns: Json;
      };
      has_restaurant_role: {
        Args: { p_restaurant_id: string; p_roles: string[] };
        Returns: boolean;
      };
      is_platform_admin: { Args: Record<PropertyKey, never>; Returns: boolean };
      regenerate_table_qr_token: {
        Args: {
          p_actor_id: string;
          p_expires_at?: string | null;
          p_table_id: string;
          p_token_hash: string;
        };
        Returns: Json;
      };
      remove_menu_category: {
        Args: {
          p_actor_id: string;
          p_category_id: string;
          p_mode?: string;
          p_target_category_id?: string | null;
        };
        Returns: Json;
      };
      revoke_restaurant_invitation: {
        Args: { p_actor_id: string; p_invitation_id: string };
        Returns: boolean;
      };
      staff_decide_customer_session: {
        Args: {
          p_actor_id: string;
          p_decision: string;
          p_note?: string | null;
          p_session_id: string;
        };
        Returns: Json;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {},
  },
} as const;
