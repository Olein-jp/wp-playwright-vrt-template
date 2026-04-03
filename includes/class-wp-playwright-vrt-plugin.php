<?php

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

final class WP_Playwright_VRT_Plugin {
	/**
	 * プラグイン初期化。
	 */
	public static function boot(): void {
		add_action( 'admin_menu', array( __CLASS__, 'register_admin_page' ) );
	}

	/**
	 * 管理画面メニュー登録。
	 */
	public static function register_admin_page(): void {
		add_management_page(
			'WP Playwright VRT',
			'WP Playwright VRT',
			'manage_options',
			'wp-playwright-vrt',
			array( __CLASS__, 'render_admin_page' )
		);
	}

	/**
	 * 管理画面の説明ページ。
	 */
	public static function render_admin_page(): void {
		if ( ! current_user_can( 'manage_options' ) ) {
			wp_die( esc_html__( 'このページを表示する権限がありません。', 'wp-playwright-vrt' ) );
		}
		?>
		<div class="wrap">
			<h1>WP Playwright VRT</h1>
			<p>このプラグインは、Playwright を使ったビジュアルリグレッションテストの雛形です。</p>
			<p>プラグインディレクトリで以下を実行してください。</p>
			<pre><code>npm install
npm run vrt:before
npm run vrt:after
npm run vrt:compare</code></pre>
			<p>
				設定ファイル:
				<code>.env</code>,
				<code>config/site.json</code>,
				<code>config/site.local.json</code>
			</p>
		</div>
		<?php
	}
}
