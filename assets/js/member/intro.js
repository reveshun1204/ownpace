const lengthOf = text => Array.from(text.trim()).length;

export function setupIntro(mount, request, expired) {
  const find = selector => mount.querySelector(selector);
  mount.innerHTML = `
    <div class="intro-editor">
      <form class="directory-dialog-body">
        <p class="intro-help">保存すると登録メンバーがプロフィールで読めます。空欄で保存すると削除されます。</p>
        <div class="intro-mode" role="group" aria-label="一言の作り方" hidden>
          <button type="button" aria-pressed="true" data-hand>自分で書く</button>
          <button type="button" aria-pressed="false" data-auto>AIで作る</button>
        </div>
        <section data-ai hidden>
          <label for="intro-keys">キーワードから下書き（任意）</label>
          <input id="intro-keys" autocomplete="off" placeholder="例：ガード、スリー好き、人見知り">
          <p class="intro-help">80文字まで。作成時にキーワードをCloudflareに送信します。名前や連絡先は入れないでください。</p>
          <button type="button" data-generate disabled>AIで下書きを作る</button>
          <div data-preview hidden><p></p><button type="button" data-apply>この文章を使う</button></div>
          <p role="status" data-result></p>
        </section>
        <label for="intro-text">一言</label>
        <textarea id="intro-text" rows="4" placeholder="バスケの楽しみ方や、好きなプレーなど" aria-describedby="intro-count"></textarea>
        <div class="intro-actions"><span id="intro-count"></span><button class="member-button" type="submit">保存する</button></div>
        <p role="alert"></p>
      </form>
    </div><p role="status" data-saved></p>`;
  const editor=mount.closest('dialog'), text=find('textarea'), save=find('[type=submit]');
  const keys=find('input'), generate=find('[data-generate]'), result=find('[data-result]'), preview=find('[data-preview]');
  const close=editor.querySelector('[data-close]'), error=find('[role=alert]');
  let saved='', waiting=false, writing=false, revision=0;
  function display(value){
    saved=value?.trim()||'';
    text.value=saved;
    refresh();
  }
  function refresh(){
    const count=lengthOf(text.value);
    find('#intro-count').textContent=count+' / 140文字';
    text.setAttribute('aria-invalid', String(count>140));
    save.disabled=writing||count>140||text.value.trim()===saved;
    generate.disabled=waiting||writing||!keys.value.trim()||lengthOf(keys.value)>80;
    close.disabled=writing;
    text.readOnly=keys.readOnly=writing;
    find('[data-apply]').disabled=writing||waiting;
  }
  function mode(ai){
    find('[data-hand]').setAttribute('aria-pressed',String(!ai));
    find('[data-auto]').setAttribute('aria-pressed',String(ai));
    find('[data-ai]').hidden=!ai;
  }
  find('[data-hand]').onclick=()=>mode(false);
  find('[data-auto]').onclick=()=>mode(true);
  editor.oncancel=e=>{if(writing)e.preventDefault();};
  editor.onclose=()=>{
    revision++;waiting=false;mode(false);text.value=saved;
    keys.value=result.textContent=error.textContent=find('[data-saved]').textContent='';
    preview.hidden=true;refresh();
  };
  text.oninput=()=>{find('[data-saved]').textContent='';error.textContent='';refresh();};
  keys.oninput=()=>{
    revision++;
    preview.hidden=true;
    result.textContent=lengthOf(keys.value)>80?'80文字以内にしてください。':'';
    refresh();
  };
  keys.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();generate.click();}};
  generate.onclick=async()=>{
    const current=++revision;
    waiting=true;result.textContent='下書きを作っています…';refresh();
    try{
      const data=await request('intro_draft',{keywords:keys.value.trim()});
      if(current!==revision)return;
      preview.querySelector('p').textContent=data.draft;
      preview.hidden=false;result.textContent='内容を確認してから使ってください。';
    }catch(e){
      if(e.kind==='auth')return expired(e);
      if(current===revision){
        const hints={
          403:'AIのアクセス権限を確認できません。運営にお知らせください。',
          409:'文章が長すぎるか、生成が途中で止まりました。キーワードを短くしてみてください。',
          422:'AIの接続設定に誤りがあります。運営にお知らせください。',
          424:'AIの接続先かリクエスト設定の確認が必要です。',
          429:'作成回数の上限です。最大10分ほど待ってから、もう一度お試しください。',
          404:'AIの接続先が見つかりません。運営にお知らせください。',
          500:'サーバーで処理に失敗しました。',
          502:'AIから正常な応答がありませんでした。',
          503:'AIを現在利用できません。時間をおいてください。',
          504:'AIの応答が遅れています。しばらくしてお試しください。'
        };
        result.textContent=(hints[e.status]||'生成結果を受け取れませんでした。')+'（'+(e.status||'通信エラー')+'）'+(preview.hidden?'':' 表示中の文章は前回の下書きです。');
      }
    }finally{waiting=false;refresh();}
  };
  find('[data-apply]').onclick=()=>{
    text.value=preview.querySelector('p').textContent;mode(false);
    preview.hidden=true;result.textContent='';error.textContent='';refresh();text.focus();
  };
  find('form').onsubmit=async e=>{
    e.preventDefault();
    if(save.disabled)return;
    writing=true;refresh();error.textContent='';
    try{
      const data=await request('intro_save',{intro:text.value.trim()});
      display(data.intro);
      find('[data-saved]').textContent=saved?'一言を保存しました。':'一言を削除しました。';
    }catch(e){if(e.kind==='auth')expired(e);else error.textContent=e.message;}
    finally{writing=false;refresh();}
  };
  return settings=>{
    if(!Object.hasOwn(settings,'intro')){mount.hidden=true;return;}
    mount.hidden=false;
    find('.intro-mode').hidden=!settings.intro_ai;
    if(!editor.open||text.value.trim()===saved)display(settings.intro);
  };
}
