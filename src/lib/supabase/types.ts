export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      app_settings: {
        Row: {
          key: string
          updated_at: string
          updated_by: string | null
          value: Json
        }
        Insert: {
          key: string
          updated_at?: string
          updated_by?: string | null
          value: Json
        }
        Update: {
          key?: string
          updated_at?: string
          updated_by?: string | null
          value?: Json
        }
        Relationships: []
      }
      audit_log: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          details: Json
          id: number
          target_user_id: string | null
        }
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          details?: Json
          id?: never
          target_user_id?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          details?: Json
          id?: never
          target_user_id?: string | null
        }
        Relationships: []
      }
      business_members: {
        Row: {
          business_id: string
          created_at: string
          invited_by: string | null
          role: Database["public"]["Enums"]["member_role"]
          user_id: string
        }
        Insert: {
          business_id: string
          created_at?: string
          invited_by?: string | null
          role: Database["public"]["Enums"]["member_role"]
          user_id: string
        }
        Update: {
          business_id?: string
          created_at?: string
          invited_by?: string | null
          role?: Database["public"]["Enums"]["member_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "business_members_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      businesses: {
        Row: {
          business_type: string | null
          created_at: string
          currency: string
          id: string
          locale: string
          logo_path: string | null
          low_margin_pct: number
          name: string
          owner_id: string
          plan: string
          report_details: Json
          stock_settings: Json
          year_start_month: number
        }
        Insert: {
          business_type?: string | null
          created_at?: string
          currency?: string
          id?: string
          locale?: string
          logo_path?: string | null
          low_margin_pct?: number
          name?: string
          owner_id: string
          plan?: string
          report_details?: Json
          stock_settings?: Json
          year_start_month?: number
        }
        Update: {
          business_type?: string | null
          created_at?: string
          currency?: string
          id?: string
          locale?: string
          logo_path?: string | null
          low_margin_pct?: number
          name?: string
          owner_id?: string
          plan?: string
          report_details?: Json
          stock_settings?: Json
          year_start_month?: number
        }
        Relationships: []
      }
      calculator_templates: {
        Row: {
          active: boolean
          calculator: string
          cost_rows: string[]
          key: string
          sort: number
          updated_at: string
        }
        Insert: {
          active?: boolean
          calculator?: string
          cost_rows: string[]
          key: string
          sort?: number
          updated_at?: string
        }
        Update: {
          active?: boolean
          calculator?: string
          cost_rows?: string[]
          key?: string
          sort?: number
          updated_at?: string
        }
        Relationships: []
      }
      categories: {
        Row: {
          archived: boolean
          business_id: string | null
          business_types: string[] | null
          color: string
          counts_as: string
          created_at: string
          icon: string
          id: string
          key: string | null
          name: string | null
          pnl_line: string | null
          sort: number
          type: string
        }
        Insert: {
          archived?: boolean
          business_id?: string | null
          business_types?: string[] | null
          color?: string
          counts_as?: string
          created_at?: string
          icon?: string
          id?: string
          key?: string | null
          name?: string | null
          pnl_line?: string | null
          sort?: number
          type: string
        }
        Update: {
          archived?: boolean
          business_id?: string | null
          business_types?: string[] | null
          color?: string
          counts_as?: string
          created_at?: string
          icon?: string
          id?: string
          key?: string | null
          name?: string | null
          pnl_line?: string | null
          sort?: number
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "categories_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      content: {
        Row: {
          active: boolean
          body: Json
          id: string
          key: string
          kind: string
          locale: string
          updated_at: string
        }
        Insert: {
          active?: boolean
          body: Json
          id?: string
          key: string
          kind: string
          locale: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          body?: Json
          id?: string
          key?: string
          kind?: string
          locale?: string
          updated_at?: string
        }
        Relationships: []
      }
      coupons: {
        Row: {
          active: boolean
          amount_off_cents: number | null
          code: string
          currency: string | null
          max_uses: number | null
          percent_off: number | null
          used: number
          valid_until: string | null
        }
        Insert: {
          active?: boolean
          amount_off_cents?: number | null
          code: string
          currency?: string | null
          max_uses?: number | null
          percent_off?: number | null
          used?: number
          valid_until?: string | null
        }
        Update: {
          active?: boolean
          amount_off_cents?: number | null
          code?: string
          currency?: string | null
          max_uses?: number | null
          percent_off?: number | null
          used?: number
          valid_until?: string | null
        }
        Relationships: []
      }
      entries: {
        Row: {
          amount_cents: number
          business_id: string
          category: string | null
          category_id: string | null
          client_id: string | null
          created_at: string
          created_by: string | null
          entry_date: string
          from_stock: boolean
          id: string
          note: string | null
          product_id: string | null
          quantity: number | null
          sold_loose: boolean
          stock_batch_id: string | null
          supplier_payment_id: string | null
          type: Database["public"]["Enums"]["entry_type"]
        }
        Insert: {
          amount_cents: number
          business_id: string
          category?: string | null
          category_id?: string | null
          client_id?: string | null
          created_at?: string
          created_by?: string | null
          entry_date: string
          from_stock?: boolean
          id?: string
          note?: string | null
          product_id?: string | null
          quantity?: number | null
          sold_loose?: boolean
          stock_batch_id?: string | null
          supplier_payment_id?: string | null
          type: Database["public"]["Enums"]["entry_type"]
        }
        Update: {
          amount_cents?: number
          business_id?: string
          category?: string | null
          category_id?: string | null
          client_id?: string | null
          created_at?: string
          created_by?: string | null
          entry_date?: string
          from_stock?: boolean
          id?: string
          note?: string | null
          product_id?: string | null
          quantity?: number | null
          sold_loose?: boolean
          stock_batch_id?: string | null
          supplier_payment_id?: string | null
          type?: Database["public"]["Enums"]["entry_type"]
        }
        Relationships: [
          {
            foreignKeyName: "entries_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "entries_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "entries_product_fk"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      entry_history: {
        Row: {
          action: string
          business_id: string
          changed_at: string
          changed_by: string | null
          entry_id: string
          id: number
          old_row: Json
        }
        Insert: {
          action: string
          business_id: string
          changed_at?: string
          changed_by?: string | null
          entry_id: string
          id?: never
          old_row: Json
        }
        Update: {
          action?: string
          business_id?: string
          changed_at?: string
          changed_by?: string | null
          entry_id?: string
          id?: never
          old_row?: Json
        }
        Relationships: []
      }
      feature_flags: {
        Row: {
          always_on: boolean
          category: string
          countries: string[] | null
          description: string | null
          key: string
          locales: string[] | null
          locked_free: boolean
          min_plan: string
          name: string
          roles: string[] | null
          rollout_percent: number
          status: string
          updated_at: string
          updated_by: string | null
          whats_new: string | null
        }
        Insert: {
          always_on?: boolean
          category?: string
          countries?: string[] | null
          description?: string | null
          key: string
          locales?: string[] | null
          locked_free?: boolean
          min_plan?: string
          name: string
          roles?: string[] | null
          rollout_percent?: number
          status?: string
          updated_at?: string
          updated_by?: string | null
          whats_new?: string | null
        }
        Update: {
          always_on?: boolean
          category?: string
          countries?: string[] | null
          description?: string | null
          key?: string
          locales?: string[] | null
          locked_free?: boolean
          min_plan?: string
          name?: string
          roles?: string[] | null
          rollout_percent?: number
          status?: string
          updated_at?: string
          updated_by?: string | null
          whats_new?: string | null
        }
        Relationships: []
      }
      feature_overrides: {
        Row: {
          enabled: boolean
          feature_key: string
          user_id: string
        }
        Insert: {
          enabled: boolean
          feature_key: string
          user_id: string
        }
        Update: {
          enabled?: boolean
          feature_key?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "feature_overrides_feature_key_fkey"
            columns: ["feature_key"]
            isOneToOne: false
            referencedRelation: "feature_flags"
            referencedColumns: ["key"]
          },
        ]
      }
      feedback: {
        Row: {
          contact: string | null
          created_at: string
          id: string
          message: string
          page: string | null
          status: string
          user_id: string | null
        }
        Insert: {
          contact?: string | null
          created_at?: string
          id?: string
          message: string
          page?: string | null
          status?: string
          user_id?: string | null
        }
        Update: {
          contact?: string | null
          created_at?: string
          id?: string
          message?: string
          page?: string | null
          status?: string
          user_id?: string | null
        }
        Relationships: []
      }
      invites: {
        Row: {
          accepted_at: string | null
          business_id: string
          created_by: string | null
          expires_at: string
          id: string
          role: Database["public"]["Enums"]["member_role"]
          token: string
        }
        Insert: {
          accepted_at?: string | null
          business_id: string
          created_by?: string | null
          expires_at?: string
          id?: string
          role: Database["public"]["Enums"]["member_role"]
          token?: string
        }
        Update: {
          accepted_at?: string | null
          business_id?: string
          created_by?: string | null
          expires_at?: string
          id?: string
          role?: Database["public"]["Enums"]["member_role"]
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "invites_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      payments: {
        Row: {
          amount_cents: number
          created_at: string
          currency: string
          gateway: string
          gateway_payment_id: string
          id: string
          invoice_url: string | null
          status: string
          subscription_id: string | null
          user_id: string | null
        }
        Insert: {
          amount_cents: number
          created_at?: string
          currency: string
          gateway: string
          gateway_payment_id: string
          id?: string
          invoice_url?: string | null
          status: string
          subscription_id?: string | null
          user_id?: string | null
        }
        Update: {
          amount_cents?: number
          created_at?: string
          currency?: string
          gateway?: string
          gateway_payment_id?: string
          id?: string
          invoice_url?: string | null
          status?: string
          subscription_id?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payments_subscription_id_fkey"
            columns: ["subscription_id"]
            isOneToOne: false
            referencedRelation: "subscriptions"
            referencedColumns: ["id"]
          },
        ]
      }
      plans: {
        Row: {
          active: boolean
          available_until: string | null
          billing_interval: string | null
          code: string
          features: Json
          is_founding: boolean
          max_subscribers: number | null
          name: string
          payment_mode: string
          period_months: number
          prices: Json
          public: boolean
          sort: number
          tier: string
          trial_days: number
        }
        Insert: {
          active?: boolean
          available_until?: string | null
          billing_interval?: string | null
          code: string
          features?: Json
          is_founding?: boolean
          max_subscribers?: number | null
          name: string
          payment_mode?: string
          period_months?: number
          prices?: Json
          public?: boolean
          sort?: number
          tier?: string
          trial_days?: number
        }
        Update: {
          active?: boolean
          available_until?: string | null
          billing_interval?: string | null
          code?: string
          features?: Json
          is_founding?: boolean
          max_subscribers?: number | null
          name?: string
          payment_mode?: string
          period_months?: number
          prices?: Json
          public?: boolean
          sort?: number
          tier?: string
          trial_days?: number
        }
        Relationships: []
      }
      products: {
        Row: {
          archived: boolean
          barcode: string | null
          business_id: string
          category_id: string | null
          company_name: string | null
          cost_cents: number
          created_at: string
          id: string
          kind: string
          loose_price_cents: number | null
          loose_unit: string | null
          low_stock_level: number | null
          name: string
          notes: string | null
          pack_size: number | null
          price_cents: number
          track_stock: boolean
          unit: string
        }
        Insert: {
          archived?: boolean
          barcode?: string | null
          business_id: string
          category_id?: string | null
          company_name?: string | null
          cost_cents: number
          created_at?: string
          id?: string
          kind?: string
          loose_price_cents?: number | null
          loose_unit?: string | null
          low_stock_level?: number | null
          name: string
          notes?: string | null
          pack_size?: number | null
          price_cents: number
          track_stock?: boolean
          unit?: string
        }
        Update: {
          archived?: boolean
          barcode?: string | null
          business_id?: string
          category_id?: string | null
          company_name?: string | null
          cost_cents?: number
          created_at?: string
          id?: string
          kind?: string
          loose_price_cents?: number | null
          loose_unit?: string | null
          low_stock_level?: number | null
          name?: string
          notes?: string | null
          pack_size?: number | null
          price_cents?: number
          track_stock?: boolean
          unit?: string
        }
        Relationships: [
          {
            foreignKeyName: "products_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          date_format: string
          default_currency: string | null
          full_name: string | null
          id: string
          last_active_at: string | null
          locale: string | null
          notify_daily: boolean
          notify_daily_time: string
          notify_payments: boolean
          notify_weekly: boolean
          platform_role: Database["public"]["Enums"]["platform_role"]
          status: string
          support_access_until: string | null
          text_size: string
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          date_format?: string
          default_currency?: string | null
          full_name?: string | null
          id: string
          last_active_at?: string | null
          locale?: string | null
          notify_daily?: boolean
          notify_daily_time?: string
          notify_payments?: boolean
          notify_weekly?: boolean
          platform_role?: Database["public"]["Enums"]["platform_role"]
          status?: string
          support_access_until?: string | null
          text_size?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          date_format?: string
          default_currency?: string | null
          full_name?: string | null
          id?: string
          last_active_at?: string | null
          locale?: string | null
          notify_daily?: boolean
          notify_daily_time?: string
          notify_payments?: boolean
          notify_weekly?: boolean
          platform_role?: Database["public"]["Enums"]["platform_role"]
          status?: string
          support_access_until?: string | null
          text_size?: string
        }
        Relationships: []
      }
      report_exports: {
        Row: {
          business_id: string
          created_at: string
          created_by: string | null
          expires_at: string | null
          format: string
          id: string
          kind: string
          language: string
          period_end: string
          period_start: string
          revoked: boolean
          summary: Json | null
          verify_code: string | null
        }
        Insert: {
          business_id: string
          created_at?: string
          created_by?: string | null
          expires_at?: string | null
          format: string
          id?: string
          kind: string
          language: string
          period_end: string
          period_start: string
          revoked?: boolean
          summary?: Json | null
          verify_code?: string | null
        }
        Update: {
          business_id?: string
          created_at?: string
          created_by?: string | null
          expires_at?: string | null
          format?: string
          id?: string
          kind?: string
          language?: string
          period_end?: string
          period_start?: string
          revoked?: boolean
          summary?: Json | null
          verify_code?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "report_exports_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      report_schedules: {
        Row: {
          active: boolean
          business_id: string
          created_by: string | null
          kind: string
          language: string
          last_sent_at: string | null
          send_day: number
        }
        Insert: {
          active?: boolean
          business_id: string
          created_by?: string | null
          kind: string
          language?: string
          last_sent_at?: string | null
          send_day?: number
        }
        Update: {
          active?: boolean
          business_id?: string
          created_by?: string | null
          kind?: string
          language?: string
          last_sent_at?: string | null
          send_day?: number
        }
        Relationships: [
          {
            foreignKeyName: "report_schedules_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_batches: {
        Row: {
          bill_no: string | null
          business_id: string
          cancelled: boolean
          cost_cents: number
          created_at: string
          created_by: string | null
          due_date: string | null
          expiry_date: string | null
          extra_cost_cents: number
          id: string
          is_opening: boolean
          loose_left: number
          loose_price_cents: number | null
          paid_cents: number
          price_cents: number
          product_id: string
          qty_in: number
          qty_left: number
          received_on: string
          supplier_id: string | null
          total_cost_cents: number
          unit_cost_cents: number
        }
        Insert: {
          bill_no?: string | null
          business_id: string
          cancelled?: boolean
          cost_cents?: never
          created_at?: string
          created_by?: string | null
          due_date?: string | null
          expiry_date?: string | null
          extra_cost_cents?: number
          id?: string
          is_opening?: boolean
          loose_left?: number
          loose_price_cents?: number | null
          paid_cents?: number
          price_cents: number
          product_id: string
          qty_in: number
          qty_left: number
          received_on: string
          supplier_id?: string | null
          total_cost_cents: number
          unit_cost_cents: number
        }
        Update: {
          bill_no?: string | null
          business_id?: string
          cancelled?: boolean
          cost_cents?: never
          created_at?: string
          created_by?: string | null
          due_date?: string | null
          expiry_date?: string | null
          extra_cost_cents?: number
          id?: string
          is_opening?: boolean
          loose_left?: number
          loose_price_cents?: number | null
          paid_cents?: number
          price_cents?: number
          product_id?: string
          qty_in?: number
          qty_left?: number
          received_on?: string
          supplier_id?: string | null
          total_cost_cents?: number
          unit_cost_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: "stock_batches_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_batches_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_batches_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_movements: {
        Row: {
          amount_cents: number | null
          batch_id: string
          bill_no: string | null
          business_id: string
          corrects_id: number | null
          created_at: string
          created_by: string | null
          entry_id: string | null
          happened_on: string
          id: number
          kind: string
          loose_qty: number
          note: string | null
          product_id: string
          qty: number
          reason: string | null
          supplier_id: string | null
          value_cents: number
        }
        Insert: {
          amount_cents?: number | null
          batch_id: string
          bill_no?: string | null
          business_id: string
          corrects_id?: number | null
          created_at?: string
          created_by?: string | null
          entry_id?: string | null
          happened_on: string
          id?: never
          kind: string
          loose_qty?: number
          note?: string | null
          product_id: string
          qty?: number
          reason?: string | null
          supplier_id?: string | null
          value_cents?: number
        }
        Update: {
          amount_cents?: number | null
          batch_id?: string
          bill_no?: string | null
          business_id?: string
          corrects_id?: number | null
          created_at?: string
          created_by?: string | null
          entry_id?: string | null
          happened_on?: string
          id?: never
          kind?: string
          loose_qty?: number
          note?: string | null
          product_id?: string
          qty?: number
          reason?: string | null
          supplier_id?: string | null
          value_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: "stock_movements_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "stock_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_entry_id_fkey"
            columns: ["entry_id"]
            isOneToOne: false
            referencedRelation: "entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      subscriptions: {
        Row: {
          amount_cents: number
          cancel_at_period_end: boolean
          created_at: string
          currency: string
          current_period_end: string | null
          gateway: string
          gateway_subscription_id: string | null
          id: string
          is_founding: boolean
          plan_code: string
          price_locked_until: string | null
          status: string
          updated_at: string
          user_id: string
        }
        Insert: {
          amount_cents?: number
          cancel_at_period_end?: boolean
          created_at?: string
          currency: string
          current_period_end?: string | null
          gateway: string
          gateway_subscription_id?: string | null
          id?: string
          is_founding?: boolean
          plan_code: string
          price_locked_until?: string | null
          status: string
          updated_at?: string
          user_id: string
        }
        Update: {
          amount_cents?: number
          cancel_at_period_end?: boolean
          created_at?: string
          currency?: string
          current_period_end?: string | null
          gateway?: string
          gateway_subscription_id?: string | null
          id?: string
          is_founding?: boolean
          plan_code?: string
          price_locked_until?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscriptions_plan_code_fkey"
            columns: ["plan_code"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["code"]
          },
        ]
      }
      supplier_payments: {
        Row: {
          amount_cents: number
          business_id: string
          created_at: string
          created_by: string | null
          entry_id: string | null
          id: string
          note: string | null
          paid_on: string
          supplier_id: string
        }
        Insert: {
          amount_cents: number
          business_id: string
          created_at?: string
          created_by?: string | null
          entry_id?: string | null
          id?: string
          note?: string | null
          paid_on: string
          supplier_id: string
        }
        Update: {
          amount_cents?: number
          business_id?: string
          created_at?: string
          created_by?: string | null
          entry_id?: string | null
          id?: string
          note?: string | null
          paid_on?: string
          supplier_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "supplier_payments_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_payments_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      suppliers: {
        Row: {
          archived: boolean
          business_id: string
          created_at: string
          id: string
          name: string
          notes: string | null
          phone: string | null
        }
        Insert: {
          archived?: boolean
          business_id: string
          created_at?: string
          id?: string
          name: string
          notes?: string | null
          phone?: string | null
        }
        Update: {
          archived?: boolean
          business_id?: string
          created_at?: string
          id?: string
          name?: string
          notes?: string | null
          phone?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "suppliers_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      webhook_events: {
        Row: {
          error: string | null
          event_id: string
          event_type: string | null
          gateway: string
          id: number
          payload: Json
          processed_at: string | null
          received_at: string
        }
        Insert: {
          error?: string | null
          event_id: string
          event_type?: string | null
          gateway: string
          id?: never
          payload: Json
          processed_at?: string | null
          received_at?: string
        }
        Update: {
          error?: string | null
          event_id?: string
          event_type?: string | null
          gateway?: string
          id?: never
          payload?: Json
          processed_at?: string | null
          received_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      accept_invite: { Args: { p_token: string }; Returns: string }
      adjust_stock: {
        Args: { b: string; p_batch: string; p_date?: string; p_loose: number; p_note?: string; p_qty: number; p_reason: string }
        Returns: undefined
      }
      batch_profit: {
        Args: { b: string; d1: string; d2: string }
        Returns: {
          batch_id: string
          cost_cents: number
          cost_of_sales_cents: number
          loose_sold: number
          packs_sold: number
          price_cents: number
          product: string
          profit_cents: number
          received_on: string
          sales_cents: number
        }[]
      }
      correct_movement: { Args: { b: string; p_id: number; p_note?: string }; Returns: undefined }
      count_stock: {
        Args: { b: string; p_batch: string; p_counted: number; p_counted_loose?: number; p_date?: string; p_note?: string }
        Returns: { loose_diff: number; qty_diff: number }[]
      }
      expiring_batches: {
        Args: { b: string; p_days?: number }
        Returns: {
          batch_id: string
          expiry_date: string
          loose: number
          product: string
          qty: number
          status: string
          value_cents: number
        }[]
      }
      open_pack: { Args: { b: string; p_batch?: string; p_count?: number; p_date?: string; p_product: string }; Returns: undefined }
      pay_supplier: { Args: { b: string; p_amount: number; p_date?: string; p_note?: string; p_supplier: string }; Returns: string }
      record_sale: {
        Args: { b: string; p_batch?: string; p_date?: string; p_loose?: boolean; p_note?: string; p_price?: number; p_product: string; p_qty: number }
        Returns: string
      }
      slow_moving: {
        Args: { b: string; p_days?: number }
        Returns: { last_sold: string | null; loose: number; name: string; product_id: string; qty: number; value_cents: number }[]
      }
      stock_config: { Args: { b: string }; Returns: Json }
      stock_costs_by_day: {
        Args: { b: string; d1: string; d2: string }
        Returns: { cost_of_sales: number; day: string; losses: number }[]
      }
      stock_in: {
        Args: {
          b: string
          p_bill?: string
          p_date?: string
          p_due?: string
          p_expiry?: string
          p_extra?: number
          p_extra_per?: string
          p_loose_price?: number
          p_note?: string
          p_opening?: boolean
          p_paid?: number
          p_price: number
          p_product: string
          p_qty: number
          p_supplier?: string
          p_unit_cost: number
        }
        Returns: string
      }
      stock_levels: {
        Args: { b: string }
        Returns: {
          loose: number
          loose_price_cents: number | null
          loose_unit: string | null
          low: boolean
          name: string
          next_expiry: string | null
          pack_size: number | null
          price_cents: number
          product_id: string
          qty: number
          unit: string
        }[]
      }
      stock_on_hand: {
        Args: { b: string; p_at?: string }
        Returns: { loose: number; name: string; product_id: string; qty: number; value_cents: number }[]
      }
      stock_overview: {
        Args: { b: string }
        Returns: { batches: number; loose: number; product_id: string; qty: number; value_cents: number }[]
      }
      supplier_balances: {
        Args: { b: string }
        Returns: {
          bought_cents: number
          name: string
          next_due: string | null
          owed_cents: number
          paid_cents: number
          phone: string | null
          supplier_id: string
        }[]
      }
      undo_sale: { Args: { b: string; p_entry: string }; Returns: undefined }
      admin_daily_stats: {
        Args: { p_days?: number }
        Returns: {
          active_users: number
          day: string
          signups: number
        }[]
      }
      admin_find_users: {
        Args: {
          p_limit?: number
          p_offset?: number
          p_query?: string
          p_role?: string
          p_status?: string
          p_tier?: string
        }
        Returns: {
          created_at: string
          email_masked: string
          entries_count: number
          last_active_at: string
          phone_masked: string
          plan_ends_at: string | null
          plan_gateway: string | null
          platform_role: Database["public"]["Enums"]["platform_role"]
          shops_count: number
          status: string
          tier: string
          total_count: number
          user_id: string
        }[]
      }
      admin_plans_ending: {
        Args: { p_days?: number }
        Returns: {
          email_masked: string
          ends_at: string
          gateway: string
          status: string
          tier: string
          user_id: string
        }[]
      }
      admin_feature_usage: { Args: never; Returns: Json }
      admin_feature_testers: {
        Args: { p_key: string }
        Returns: { email_masked: string; enabled: boolean; user_id: string }[]
      }
      admin_sign_out_user: { Args: { target: string }; Returns: number }
      admin_stats: { Args: never; Returns: Json }
      admin_user_summary: { Args: { p_user_id: string }; Returns: Json }
      admin_view_user: { Args: { target: string }; Returns: Json }
      feature_enabled: {
        Args: { p_key: string; uid?: string }
        Returns: boolean
      }
      is_active: { Args: never; Returns: boolean }
      is_admin: { Args: never; Returns: boolean }
      is_pro: { Args: { uid?: string }; Returns: boolean }
      is_team: { Args: never; Returns: boolean }
      low_margin_products: {
        Args: { b: string }
        Returns: {
          id: string
          level: string
          margin_pct: number
          name: string
        }[]
      }
      mask_phone: { Args: { p_phone: string }; Returns: string }
      my_access_log: {
        Args: never
        Returns: {
          viewed_at: string
        }[]
      }
      my_company_names: { Args: { b: string }; Returns: string[] }
      my_features: { Args: never; Returns: string[] }
      my_role: {
        Args: { b: string }
        Returns: Database["public"]["Enums"]["member_role"]
      }
      my_sessions: {
        Args: never
        Returns: {
          created_at: string
          is_current: boolean
          last_seen_at: string
          session_id: string
          user_agent: string
        }[]
      }
      plan_available: { Args: { p_code: string }; Returns: boolean }
      plan_spots_left: { Args: { p_code: string }; Returns: number }
      purge_old_entry_history: { Args: never; Returns: number }
      admin_report_counts: {
        Args: { days?: number }
        Returns: { kind: string; made: number }[]
      }
      business_tier: { Args: { b: string }; Returns: string }
      logo_business: { Args: { name: string }; Returns: string }
      is_supported_locale: { Args: { code: string }; Returns: boolean }
      report_by_category: {
        Args: { b: string; d1: string; d2: string }
        Returns: {
          category_id: string | null
          counts_as: string
          key: string | null
          name: string | null
          pnl_line: string | null
          share: number | null
          total: number
          type: string
        }[]
      }
      report_by_period: {
        Args: { b: string; d1: string; d2: string; grain?: string }
        Returns: {
          days_recorded: number
          expenses: number
          hidden_costs: number
          income: number
          period: string
          profit: number
        }[]
      }
      report_products: {
        Args: { b: string; d1: string; d2: string }
        Returns: {
          company_name: string | null
          est_cost: number
          kind: string
          margin_pct: number | null
          name: string
          product_id: string
          profit: number
          qty: number
          sales: number
        }[]
      }
      report_summary: {
        Args: { b: string; d1: string; d2: string }
        Returns: {
          cash_profit: number
          cost_of_sales: number
          days_recorded: number
          entries: number
          gross_profit: number
          hidden_costs: number
          income: number
          operating: number
          other_income: number
          owner_costs: number
          real_profit: number
          sales: number
        }[]
      }
      verify_report: {
        Args: { p_code: string }
        Returns: {
          kind: string
          made_at: string
          period_end: string
          period_start: string
          shop: string
          status: string
          summary: Json | null
        }[]
      }
      restore_entry_from_history: {
        Args: { p_history_id: number }
        Returns: string
      }
      seed_business_categories: { Args: { b: string }; Returns: undefined }
      touch_last_active: { Args: never; Returns: undefined }
      user_tier: { Args: { uid?: string }; Returns: string }
    }
    Enums: {
      entry_type: "income" | "expense"
      member_role: "owner" | "staff" | "viewer"
      platform_role: "user" | "support" | "admin"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      entry_type: ["income", "expense"],
      member_role: ["owner", "staff", "viewer"],
      platform_role: ["user", "support", "admin"],
    },
  },
} as const
