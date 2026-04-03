<?php
/**
 * Plugin Name: WP Playwright VRT Template
 * Description: WordPress サイト向けに Playwright のビジュアルリグレッションテストを実行するための雛形プラグインです。
 * Version: 0.1.0
 * Author: VRT Team
 * Requires at least: 6.0
 * Requires PHP: 7.4
 * Text Domain: wp-playwright-vrt
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

define( 'WP_PLAYWRIGHT_VRT_VERSION', '0.1.0' );
define( 'WP_PLAYWRIGHT_VRT_FILE', __FILE__ );
define( 'WP_PLAYWRIGHT_VRT_DIR', plugin_dir_path( __FILE__ ) );
define( 'WP_PLAYWRIGHT_VRT_URL', plugin_dir_url( __FILE__ ) );

require_once WP_PLAYWRIGHT_VRT_DIR . 'includes/class-wp-playwright-vrt-plugin.php';

WP_Playwright_VRT_Plugin::boot();
